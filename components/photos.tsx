"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PhoneLink } from "@/components/phone-link";
import { HueAtWork, Working } from "@/components/working";
import { photoRun, type Ask } from "@/lib/photo-run";
import { BATCH } from "@/lib/photos";

const useRun = () => useSyncExternalStore(photoRun.subscribe, photoRun.snapshot, photoRun.blank);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const never = () => () => {};
const onIphone = () => /iPhone|iPad/.test(navigator.userAgent);

const PHOTO = /\.(jpe?g|png|webp|hei[cf])$/i;

/** Every photo in what was dropped, looking inside folders too. */
async function photosIn(drop: DataTransfer): Promise<File[]> {
  // Both lists empty themselves as soon as this event is over, so they are read before any waiting.
  const entries = [...drop.items].map((i) => i.webkitGetAsEntry?.()).filter((e) => e != null);
  const loose = [...drop.files];
  if (!entries.some((e) => e.isDirectory)) return loose.filter((f) => f.type.startsWith("image/") || PHOTO.test(f.name));
  const found: File[] = [];
  const open = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.name.startsWith(".")) return;
    if (entry.isFile) {
      if (PHOTO.test(entry.name)) await new Promise<void>((done) => (entry as FileSystemFileEntry).file((f) => { found.push(f); done(); }, () => done()));
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // A folder is handed over a hundred files at a time.
    for (;;) {
      const some = await new Promise<FileSystemEntry[]>((done) => reader.readEntries(done, () => done([])));
      if (!some.length) return;
      for (const e of some) await open(e);
    }
  };
  for (const e of entries) await open(e);
  return found;
}

/** Lets photos be dropped anywhere on the page. A near miss would otherwise make the browser leave to show the photo. */
function useDrop(active: boolean, take: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const [empty, setEmpty] = useState(false);
  const latest = useRef({ active, take });
  useEffect(() => { latest.current = { active, take }; });
  useEffect(() => {
    const files = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    let leaving: ReturnType<typeof setTimeout>;
    const drag = (e: DragEvent) => {
      if (!files(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = latest.current.active ? "copy" : "none";
      setOver(latest.current.active);
      // Sent several times a second while files are held over the page, so silence means they have gone.
      clearTimeout(leaving);
      leaving = setTimeout(() => setOver(false), 500);
    };
    const drop = async (e: DragEvent) => {
      if (!files(e)) return;
      e.preventDefault();
      clearTimeout(leaving);
      setOver(false);
      if (!latest.current.active) return;
      const photos = await photosIn(e.dataTransfer!);
      setEmpty(!photos.length);
      if (photos.length) latest.current.take(photos);
    };
    window.addEventListener("dragover", drag);
    window.addEventListener("drop", drop);
    return () => { clearTimeout(leaving); window.removeEventListener("dragover", drag); window.removeEventListener("drop", drop); };
  }, []);
  return { over, empty };
}

export function PhotoImport({ disabled, account }: { disabled: boolean; account: string }) {
  const run = useRun();
  const router = useRouter();
  /** Photos taken one by one can each be a run of their own, so what any of them found is remembered. */
  const gained = useRef(false);
  useEffect(() => { if (run.found) { gained.current = true; router.refresh(); } }, [run.found, router]);
  const { working, total, done, found, again, repeats, before, unread, older, asks, finds, error } = run;
  const [handing, setHanding] = useState(false);
  /** Closet pictures taken so far, while that round is under way. A phone hands them over one at a time. */
  const [taken, setTaken] = useState(0);
  /** Those not sent yet. Closet pictures overlap, so they are read in groups, where the same shirt twice is one shirt. */
  const roll = useRef<Promise<File>[]>([]);
  const send = useCallback(async () => {
    const shots = await Promise.allSettled(roll.current.splice(0));
    await photoRun.start(shots.flatMap((s) => (s.status === "fulfilled" ? [s.value] : [])), account, true);
  }, [account]);
  // Leaving for another page counts as being done.
  useEffect(() => () => void send(), [send]);
  const snap = (files: File[]) => {
    // Copied, because a phone may drop a picture once the camera opens for the next one.
    roll.current.push(...files.map(async (f) => new File([await f.arrayBuffer()], f.name, { type: f.type, lastModified: f.lastModified })));
    setTaken(taken + files.length);
    if (roll.current.length >= BATCH) void send();
  };
  const finish = async () => {
    await send();
    setTaken(0);
    setLeaving(true);
  };
  /** They said they are done, so their wardrobe opens as soon as there is nothing left to read. */
  const [leaving, setLeaving] = useState(false);
  const ready = leaving && !working && !asks.length;
  useEffect(() => { if (ready && gained.current && !error) router.push("/wardrobe/review"); }, [ready, error, router]);
  const iphone = useSyncExternalStore(never, onIphone, () => false);
  const notes = [
    repeats > 0 && `Skipped ${count(repeats, "repeat")}.`,
    before > 0 && `${before === total ? "All of them were" : `${before} ${before === 1 ? "was" : "were"}`} already read on an earlier visit.`,
    unread > 0 && `${unread} could not be opened or read.`,
    older > 0 && `Read the newest ${total} and left out ${older} older ${older === 1 ? "one" : "ones"}.`,
  ].filter(Boolean).join(" ");
  const { over, empty } = useDrop(!disabled, (files) => photoRun.start(files, account));
  const picker = (label: string, className: string, camera = false) => (
    <label className={`button file ${className}`}>
      {label}
      <input
        ref={(el) => {
          if (!el) return;
          const closed = () => setHanding(false);
          el.addEventListener("cancel", closed);
          return () => el.removeEventListener("cancel", closed);
        }}
        type="file" accept="image/*" multiple disabled={disabled} capture={camera ? "environment" : undefined}
        // Emptied before choosing, not after: a phone may drop the photos once the box is empty.
        onClick={(e) => { e.currentTarget.value = ""; setHanding(true); }}
        onChange={(e) => {
          setHanding(false);
          const files = [...(e.target.files ?? [])];
          if (!files.length) return;
          setLeaving(false);
          if (camera) snap(files); else void photoRun.start(files, account);
        }}
      />
    </label>
  );
  return (
    <div className="stack dropzone" data-over={over ? "" : undefined}>
      {taken > 0 && (
        <div className="stack">
          <p>{count(taken, "photo")} taken. Keep going in any order, and DressUp sorts out what is what.</p>
          <div className="row">
            {picker("Take another", "touch", true)}
            <button type="button" className="button quiet" onClick={() => void finish()}>I&apos;m done</button>
          </div>
        </div>
      )}
      {working && !asks[0] && <Working job="photos" />}
      {working && <progress max={total} value={done} aria-label="Photos read" />}
      {(working || total > 0) && (
        <p role="status">
          {working ? `${done} of ${count(total, "photo")} read, ${count(found, "new item")} so far. You can look around DressUp. If you switch apps, it carries on when you come back.`
            : found || again ? `Found ${count(found, "new item")}${again ? ` and recognised ${again} you already have` : ""}. ${notes}`
            : notes || "No clothes found in those photos."}
        </p>
      )}
      {finds.length > 0 && <div className="finds">{finds.map((c, i) => <img key={i} src={c} alt="" />)}</div>}
      {leaving && !ready && <p>{asks.length ? "Last thing: point yourself out below, or skip it. Then your wardrobe opens." : "That's everything. Your wardrobe opens as soon as these are read."}</p>}
      {handing && !working && <p role="status">Waiting for your photos. After you tap Add, a phone can take a minute to hand over a lot of them, so keep this page open.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {empty && <p className="error" role="alert">There were no photos in that. DressUp reads JPEG, PNG, WebP and HEIC pictures.</p>}
      {asks[0] && !taken && <WhoIsYou key={asks[0].id} ask={asks[0]} left={asks.length} />}
      {working || total > 0 || taken > 0 ? (
        <div className="row">
          {!taken && (
            <>
              {picker("Add more photos", "quiet")}
              {picker("Take a photo", "quiet touch", true)}
              {working && <button type="button" className="link" onClick={() => photoRun.stop()}>Stop reading</button>}
            </>
          )}
          {!working && !taken && before > 0 && <button type="button" className="link" onClick={() => photoRun.repeat()}>Read them all again</button>}
        </div>
      ) : (
        <div className="ways">
          <section>
            <h3>Photos you already have</h3>
            <p>Pictures of you, head to toe if you can. Twenty is a good start, and DressUp reads up to 100 at a time.</p>
            {iphone && <p>To pick them all at once, search for your name, touch one picture, then slide across the rest.</p>}
            <div className="row">{picker("Choose photos", "")}<span className="droptext">{over ? "Let go to add them" : "or drop them here"}</span></div>
          </section>
          <section className="touch">
            <h3>Your closet</h3>
            <p>Take as many photos as you like, in any order. No need to tidy up first. DressUp sorts it by type, but it can only list what it can see, so spread things out a little.</p>
            <div className="row">{picker("Photograph my closet", "quiet", true)}</div>
          </section>
          <section className="mouse">
            <h3>Photos on your phone</h3>
            <p>Add them from there, or walk along your closet and take as many as you like.</p>
            <PhoneLink />
          </section>
        </div>
      )}
    </div>
  );
}

function WhoIsYou({ ask, left }: { ask: Ask; left: number }) {
  const { url, size, people } = ask;
  return (
    <section className="who" aria-label="Group photos">
      <h3>Which one is you?</h3>
      <p>Tap yourself and DressUp reads only your clothes. {left > 1 && `${left} group photos to go.`}</p>
      <div className="people">
        <img src={url} width={size.width} height={size.height} style={{ height: "auto", width: "auto" }} alt={`Group photo with ${count(people.length, "person", "people")} outlined`} />
        {people.map(([x1, y1, x2, y2], i) => (
          <button
            key={i} type="button" aria-label={`Person ${i + 1} from the left`} onClick={() => photoRun.answer(ask.id, i)}
            style={{ left: `${(x1 / size.width) * 100}%`, top: `${(y1 / size.height) * 100}%`, width: `${((x2 - x1) / size.width) * 100}%`, height: `${((y2 - y1) / size.height) * 100}%` }}
          />
        ))}
      </div>
      <div className="row">
        <button type="button" className="button quiet" onClick={() => photoRun.answer(ask.id, null)}>I&apos;m not outlined</button>
        {left > 1 && <button type="button" className="link" onClick={() => photoRun.skipAll()}>Skip all {left}</button>}
      </div>
    </section>
  );
}

/** In the layout: shows progress on other pages, and warns before a reload would lose it. */
export function PhotoStrip() {
  const { working, total, done, asks } = useRun();
  const router = useRouter();
  const path = usePathname();
  const was = useRef(false);
  const busy = working || asks.length > 0;

  useEffect(() => {
    if (was.current && !working) router.refresh();
    was.current = working;
  }, [working, router]);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  if (!busy || path === "/wardrobe/add" || path === "/welcome") return null;
  return (
    <div className="mail"><div className="wide">
      {working && <HueAtWork />}
      <p role="status">{working ? `${done} of ${count(total, "photo")} read` : `${count(asks.length, "group photo needs", "group photos need")} you to point yourself out`}</p>
      <Link className="link" href="/wardrobe/add">{working ? "See progress" : "Point yourself out"}</Link>
    </div></div>
  );
}
