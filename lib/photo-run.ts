import { BATCH, cropArea, LANES, newest, readingSize, samePicture, THUMB, type Box, type PhotoResult } from "./photos";

/**
 * Reads a year of photos from the browser. It lives outside any page, so it carries on while someone looks around.
 * Photos are opened one at a time and shrunk at once: a phone runs out of memory holding many full-size ones.
 */

interface Size { width: number; height: number }
interface Shot { file: File; key: string; blob: Blob; size: Size; cutOut: boolean }
/** A group photo waiting for its owner to say who they are. */
export interface Ask { id: string; url: string; size: Size; people: Box[] }

export interface RunState {
  working: boolean; total: number; done: number; found: number; again: number;
  /** Repeats of another chosen photo. */
  repeats: number;
  /** Read on an earlier visit. */
  before: number;
  unread: number;
  /** Left out because newer ones were chosen too. */
  older: number;
  asks: Ask[];
  /** Latest crops, to show something is happening. */
  finds: string[];
  error?: string;
}

const EMPTY: RunState = { working: false, total: 0, done: 0, found: 0, again: 0, repeats: 0, before: 0, unread: 0, older: 0, asks: [], finds: [] };
/** Most photos take seconds. A full closet is a long list, so it may take much longer, but not this long. */
const GIVE_UP_MS = 120_000;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A phone pauses the page and cuts its requests when someone switches apps or locks the screen. */
const inFront = () => new Promise<void>((done) => {
  if (!document.hidden) return done();
  const look = () => { if (!document.hidden) { document.removeEventListener("visibilitychange", look); done(); } };
  document.addEventListener("visibilitychange", look);
});

function draw(image: ImageBitmap, area: Size & { x: number; y: number }, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  canvas.getContext("2d")!.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}
/** Opens a photo in whatever way this browser can. Only Safari reads an iPhone's HEIC photos by itself. */
export async function openPhoto(file: File): Promise<ImageBitmap | null> {
  const own = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (own) return own;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await createImageBitmap(img);
  } catch {
    // A large download, so it is fetched only once a photo needs it.
    const { heicTo, isHeic } = await import("heic-to/next");
    return (await isHeic(file)) ? await heicTo({ blob: file, type: "bitmap" }) : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Safari holds on to a canvas's memory until it is emptied. */
const release = (canvas: HTMLCanvasElement) => { canvas.width = 0; canvas.height = 0; };
const jpeg = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));

async function fingerprint(pixels: Uint8ClampedArray) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(pixels)));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

class PhotoRun {
  private state = EMPTY;
  private listeners = new Set<() => void>();
  private files: File[] = [];
  private mine: Shot[] = [];
  private held = new Map<string, Shot>();
  private thumbs: Uint8ClampedArray[] = [];
  private lanes = 0;
  private failures = 0;
  private turn: Promise<unknown> = Promise.resolve();
  private store = "";
  private read = new Set<string>();
  private chosen: File[] = [];
  private flush?: ReturnType<typeof setTimeout>;
  private awake?: WakeLockSentinel;
  private sorting = false;
  /** How often they have left the page for another app or tab. */
  private left = 0;
  private watching = false;

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.state;
  blank = () => EMPTY;

  private set(change: Partial<RunState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((l) => l());
  }
  private add(key: "done" | "found" | "again" | "repeats" | "before" | "unread", n: number) {
    if (n) this.set({ [key]: this.state[key] + n });
  }

  /** With `keep`, these belong with the photos before them, even if those have been read by now. */
  async start(files: File[], account: string, keep = false): Promise<void> {
    if (!files.length || this.sorting) return;
    if (this.state.working || (keep && this.state.total)) return this.more(files, account, keep);
    this.store = `dressup-photos-${account}`;
    try { this.read = new Set(JSON.parse(localStorage.getItem(this.store) ?? "[]")); } catch { this.read = new Set(); }
    // Shown at once: finding the newest of several hundred takes a moment.
    this.sorting = true;
    this.files = [];
    this.set({ ...EMPTY, asks: this.state.asks, working: true, total: files.length });
    this.chosen = await newest(files);
    if (!this.sorting) return this.set({ working: false, total: 0 });
    this.sorting = false;
    this.begin(files.length - this.chosen.length);
  }

  /** Photos chosen while others are being read join the queue. */
  private async more(files: File[], account: string, keep: boolean): Promise<void> {
    const chosen = await newest(files);
    // The last batch may have finished in the meantime.
    if (!this.state.working && !keep) return this.start(files, account);
    this.chosen.push(...chosen);
    this.files.push(...chosen);
    this.failures = 0;
    this.set({ total: this.state.total + chosen.length, older: this.state.older + files.length - chosen.length, error: undefined });
    this.pump();
  }

  /** Reads photos that were skipped as already read, for someone who removed clothes and wants them back. */
  repeat() {
    if (this.state.working) return;
    this.read.clear();
    this.begin();
  }

  private begin(older = 0) {
    this.files = [...this.chosen];
    this.thumbs = [];
    this.failures = 0;
    // Group photos from an earlier choice still need an answer.
    this.set({ ...EMPTY, asks: this.state.asks, working: true, total: this.files.length, older });
    this.pump();
  }

  /** Batches already sent are finished, because they are paid for. */
  stop() {
    if (this.sorting) { this.sorting = false; return; }
    this.set({ total: this.state.total - this.files.length });
    this.files = [];
  }

  answer(id: string, person: number | null) {
    const ask = this.state.asks.find((a) => a.id === id);
    const shot = this.held.get(id);
    if (!ask || !shot) return;
    this.held.delete(id);
    URL.revokeObjectURL(ask.url);
    this.set({ asks: this.state.asks.filter((a) => a !== ask) });
    if (person === null) {
      this.remember([shot]);
      return this.readMine();
    }
    this.set({ total: this.state.total + 1 });
    this.turn = this.turn.then(async () => {
      // Cut from the original, which has far more detail than the shrunken copy.
      const cut = await this.open(shot.file, { box: ask.people[person], size: ask.size });
      if (cut) this.mine.push({ ...cut, key: shot.key });
      else { this.add("unread", 1); this.add("done", 1); }
    });
    this.readMine();
  }

  /** A few taps in a row are read together, which costs less and spots repeats between them. The last answer starts it at once. */
  private readMine() {
    clearTimeout(this.flush);
    this.flush = setTimeout(() => void this.turn.then(() => { if (this.mine.length) this.pump(); }), this.state.asks.length ? 4000 : 0);
  }

  skipAll() {
    this.remember(this.state.asks.flatMap((a) => this.held.get(a.id) ?? []));
    this.dropAsks();
    this.readMine();
  }

  private dropAsks() {
    this.state.asks.forEach((a) => { URL.revokeObjectURL(a.url); this.held.delete(a.id); });
    this.set({ asks: [] });
  }

  private pump() {
    if (!this.state.working) this.set({ working: true });
    if (!this.watching) {
      this.watching = true;
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) { this.left++; this.awake = undefined; } else if (this.state.working) this.stayAwake();
      });
    }
    this.stayAwake();
    while (this.lanes < LANES) {
      this.lanes++;
      void this.lane().finally(() => {
        if (--this.lanes) return;
        // Something may have been tapped while the last batch was finishing.
        if (this.files.length || this.mine.length >= BATCH || (this.mine.length && !this.state.asks.length)) return this.pump();
        this.set({ working: false });
        void this.awake?.release().catch(() => {});
        this.awake = undefined;
      });
    }
  }

  /** Keeps the screen on. The browser drops this whenever the page is hidden, so it is asked for again on coming back. */
  private stayAwake() {
    if (!this.awake) {
      void navigator.wakeLock?.request("screen").then((lock) => { if (this.state.working && !this.awake) this.awake = lock; else void lock.release(); }).catch(() => {});
    }
  }

  private async lane() {
    for (;;) {
      const batch = await this.take();
      if (!batch.length) return;
      await this.send(batch);
      this.add("done", batch.length);
    }
  }

  /** One lane at a time, so only one full-size photo is ever open. */
  private take(): Promise<Shot[]> {
    const next = this.turn.then(async () => {
      const batch: Shot[] = [];
      while (batch.length < BATCH && this.files.length) {
        const shot = await this.open(this.files.shift()!);
        if (typeof shot === "object" && shot) batch.push(shot);
      }
      return batch.length ? batch : this.mine.splice(0, BATCH);
    });
    this.turn = next.catch(() => {});
    return next;
  }

  /** Shrinks a photo for reading. Null means it was a repeat or could not be opened, which is counted here. */
  private async open(file: File, person?: { box: Box; size: Size }): Promise<Shot | null> {
    const image = await openPhoto(file).catch(() => null);
    const area = image && (person ? cropArea(person.box, person.size, image) : { x: 0, y: 0, width: image.width, height: image.height });
    if (!image || !area) {
      image?.close();
      if (!person) { this.add("unread", 1); this.add("done", 1); }
      return null;
    }
    try {
      let key = "";
      if (!person) {
        const tiny = draw(image, area, THUMB, THUMB);
        const pixels = tiny.getContext("2d")!.getImageData(0, 0, THUMB, THUMB).data;
        release(tiny);
        key = await fingerprint(pixels);
        const skip = this.read.has(key) ? "before" : this.thumbs.some((t) => samePicture(t, pixels)) ? "repeats" : null;
        // Its twin is being read, so there is no need to look at this one next time either.
        if (skip === "repeats") this.read.add(key);
        if (skip) { this.add(skip, 1); this.add("done", 1); return null; }
        this.thumbs.push(pixels);
      }
      const size = readingSize(area.width, area.height);
      const canvas = draw(image, area, size.width, size.height);
      let blob = await jpeg(canvas, 0.82);
      // Four photos have to fit in one request.
      if (blob && blob.size > 1_000_000) blob = await jpeg(canvas, 0.55);
      release(canvas);
      if (!blob) throw new Error("The photo could not be shrunk");
      return { file, key, blob, size, cutOut: Boolean(person) };
    } catch {
      if (!person) { this.add("unread", 1); this.add("done", 1); }
      return null;
    } finally {
      image.close();
    }
  }

  private async ask(batch: Shot[]): Promise<{ result: PhotoResult; status: number }> {
    const body = new FormData();
    if (batch[0].cutOut) body.append("cutOut", "1");
    batch.forEach((s) => body.append("photo", s.blob, "photo.jpg"));
    const response = await fetch("/api/photos", { method: "POST", body, signal: AbortSignal.timeout(GIVE_UP_MS) });
    return { result: await response.json(), status: response.status };
  }

  private async send(batch: Shot[]) {
    let reply: Awaited<ReturnType<PhotoRun["ask"]>> | null = null;
    for (let tries = 0; tries < 2;) {
      await inFront();
      const leaving = this.left;
      reply = await this.ask(batch).catch(() => null);
      if (reply && reply.status < 500) break;
      // Cut off because they looked at something else, which says nothing about the service. It goes again once they are back.
      if (reply || this.left === leaving) tries++;
      // A phone changing networks, or a busy service, usually recovers in moments.
      if (tries < 2) await wait(2000);
    }
    if (!reply || "error" in reply.result) {
      this.add("unread", batch.length);
      this.failures++;
      // Signed out or switched off will not get better by carrying on. Neither will two failures in a row.
      if (this.failures >= 2 || (reply && reply.status < 500)) {
        this.stop();
        this.set({
          error: reply && "error" in reply.result && reply.status < 500 ? reply.result.error
            : "Reading stopped because the connection or the service failed. Everything found is saved. Choose the same photos again to carry on.",
        });
      }
      return;
    }
    this.failures = 0;
    const { found, seenAgain, groups, pictures } = reply.result;
    this.add("found", found);
    this.add("again", seenAgain);
    await this.savePictures(batch, pictures).catch(() => {});

    const waiting = new Set<Shot>();
    const asks: Ask[] = [];
    for (const { photo, people } of groups) {
      const shot = batch[photo];
      const clear = shot ? people.filter((b) => cropArea(b, shot.size, shot.size)).sort((a, b) => a[0] - b[0]) : [];
      if (!clear.length || waiting.has(shot)) continue;
      waiting.add(shot);
      const id = crypto.randomUUID();
      this.held.set(id, shot);
      asks.push({ id, url: URL.createObjectURL(shot.blob), size: shot.size, people: clear });
    }
    if (asks.length) this.set({ asks: [...this.state.asks, ...asks] });
    this.remember(batch.filter((s) => !waiting.has(s)));
  }

  private async savePictures(batch: Shot[], pictures: { id: string; photo: number; box: Box }[]) {
    const crops: { id: string; image: string }[] = [];
    for (const [n, shot] of batch.entries()) {
      const wanted = pictures.filter((p) => p.photo === n);
      if (!wanted.length) continue;
      const image = await createImageBitmap(shot.blob);
      for (const { id, box } of wanted) {
        const area = cropArea(box, shot.size, image);
        if (!area) continue;
        const scale = Math.min(1, 480 / Math.max(area.width, area.height));
        const canvas = draw(image, area, area.width * scale, area.height * scale);
        crops.push({ id, image: canvas.toDataURL("image/jpeg", 0.8) });
        release(canvas);
      }
      image.close();
    }
    if (!crops.length) return;
    const save = () => fetch("/api/photos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(crops), signal: AbortSignal.timeout(GIVE_UP_MS) });
    await save().catch(async () => { await inFront(); await save(); });
    this.set({ finds: [...this.state.finds, ...crops.map((c) => c.image)].slice(-14) });
  }

  /** Notes which photos are finished with, so choosing them again carries on rather than starting over. Only a short code is kept. */
  private remember(shots: Shot[]) {
    shots.forEach((s) => s.key && this.read.add(s.key));
    try { localStorage.setItem(this.store, JSON.stringify([...this.read].slice(-5000))); } catch { /* Private browsing may refuse. */ }
  }
}

export const photoRun = new PhotoRun();
