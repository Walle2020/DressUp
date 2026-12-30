"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { openPhoto } from "@/lib/photo-run";

// The size of an Instagram portrait post. It also fits in a story.
const [W, H] = [1080, 1350];
const SAYS = "DressUp dressed me up";
const FILE = "dressup-outfit.jpg";

const asData = async (address: string) => {
  const blob = await (await fetch(address)).blob();
  return new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = fail; r.readAsDataURL(blob); });
};

/** A drawing from the page as a picture. On its own it loses the page's styles, files and shared patterns, so all three go with it. */
async function pictureOf(drawing: SVGSVGElement, width: number): Promise<HTMLCanvasElement> {
  const copy = drawing.cloneNode(true) as SVGSVGElement;
  const { width: w, height: h } = drawing.viewBox.baseVal;
  const height = Math.round((width * h) / w);
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  const skin = getComputedStyle(document.documentElement).getPropertyValue("--skin").trim() || "#c08f6d";
  copy.querySelectorAll<SVGElement>(".body").forEach((b) => b.setAttribute("fill", skin));
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  for (const id of new Set([...copy.outerHTML.matchAll(/url\((?:&quot;|["'])?#([\w-]+)/g)].map((m) => m[1]))) {
    const shared = !copy.querySelector(`#${CSS.escape(id)}`) && document.getElementById(id);
    if (shared) defs.append(shared.cloneNode(true));
  }
  copy.prepend(defs);
  await Promise.all([...copy.querySelectorAll("image")].map(async (i) => i.setAttribute("href", await asData(i.getAttribute("href")!))));

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  const context = canvas.getContext("2d")!;
  // Safari can call a drawing ready before the pictures inside it are, so it is drawn again a moment later.
  for (const wait of [0, 150]) {
    if (wait) await new Promise((next) => setTimeout(next, wait));
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
  }
  return canvas;
}

/** Writes the words as large as fits, one line each. */
function write(context: CanvasRenderingContext2D, lines: string[], x: number, y: number, width: number, most: number) {
  const family = getComputedStyle(document.body).fontFamily;
  const set = (size: number) => {
    context.font = `500 ${size}px ${family}`;
    if ("fontStretch" in context) context.fontStretch = "condensed";
    if ("letterSpacing" in context) context.letterSpacing = `${-0.03 * size}px`;
  };
  set(most);
  const size = Math.min(most, (most * width) / Math.max(...lines.map((l) => context.measureText(l).width)));
  set(size);
  context.fillStyle = "#000";
  context.textBaseline = "alphabetic";
  lines.forEach((l, i) => context.fillText(l, x, y + size * (0.8 + i * 0.96)));
}

async function makeCard(figure: SVGSVGElement, hue: SVGSVGElement, sky: string, photo: ImageBitmap | null): Promise<Blob> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [W, H];
  const context = canvas.getContext("2d")!;
  const mascot = await pictureOf(hue, photo ? 330 : 460);
  /** Hue on a rail whose middle is at `y`. The rail is as thick as the one in the drawing. */
  const perch = (x: number, y: number, long: number) => {
    const unit = mascot.width / 170;
    context.fillStyle = "#3b0d1c";
    context.fillRect(0, y - 2.5 * unit, long, 5 * unit);
    context.drawImage(mascot, x, y - 105.5 * unit);
  };
  const address = (x: number, y: number, align: CanvasTextAlign) => {
    context.font = `500 30px ${getComputedStyle(document.body).fontFamily}`;
    if ("fontStretch" in context) context.fontStretch = "normal";
    if ("letterSpacing" in context) context.letterSpacing = "0px";
    context.fillStyle = "#3b0d1c";
    context.textAlign = align;
    context.fillText(window.location.host, x, y);
  };
  context.fillStyle = sky;
  context.fillRect(0, 0, W, H);
  if (photo) {
    // Their photo fills the card above a band for the words. Heads are near the top, so that is what is kept.
    const tall = 1040;
    const scale = Math.max(W / photo.width, tall / photo.height);
    const [w, h] = [photo.width * scale, photo.height * scale];
    context.save();
    context.beginPath();
    context.rect(0, 0, W, tall);
    context.clip();
    context.drawImage(photo, (W - w) / 2, (tall - h) * 0.25, w, h);
    context.restore();
    write(context, ["DressUp", "dressed me up"], 64, tall + 50, 560, 124);
    address(W - 64, H - 58, "right");
    perch(W - mascot.width - 40, tall, W);
  } else {
    const person = await pictureOf(figure, 440);
    write(context, ["DressUp", "dressed", "me up"], 64, 84, 520, 190);
    context.drawImage(person, W - person.width - 54, (H - person.height) / 2 + 10);
    perch(70, H - 190, 560);
    address(66, H - 64, "left");
  }
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("No picture"))), "image/jpeg", 0.92));
}

/** Makes a card about today's outfit to post anywhere. It is put together on the owner's device, and their photo stays there. `children` is Hue. */
export function ShareOutfit({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const hue = useRef<HTMLDivElement>(null);
  const turn = useRef(0);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [card, setCard] = useState<{ file: File; url: string } | null>(null);
  const [problem, setProblem] = useState("");
  const [stuck, setStuck] = useState(false);
  useEffect(() => () => { if (card) URL.revokeObjectURL(card.url); }, [card]);

  // Made ahead of the tap on Share: a phone only opens its share sheet straight after a tap.
  const make = async (picture: ImageBitmap | null) => {
    const mine = ++turn.current;
    setProblem("");
    try {
      const figure = document.querySelector<SVGSVGElement>(".dressed-now .look .figure")!;
      const sky = getComputedStyle(figure.closest(".day")!).getPropertyValue("--sky").trim();
      const blob = await makeCard(figure, hue.current!.querySelector("svg")!, sky, picture);
      if (mine === turn.current) { setPhoto(picture); setCard({ file: new File([blob], FILE, { type: "image/jpeg" }), url: URL.createObjectURL(blob) }); }
    } catch (error) {
      console.warn("The card could not be made", error);
      if (mine === turn.current) setProblem("The card could not be made. Close this and try again.");
    }
  };
  const choose = async (file?: File) => {
    if (!file) return;
    const picture = await openPhoto(file);
    if (picture) await make(picture); else setProblem("That photo could not be opened. Try another.");
  };
  const picker = (label: string, className: string, camera = false) => (
    <label className={`button quiet file ${className}`}>
      {label}
      <input type="file" accept="image/*" capture={camera ? "user" : undefined} onClick={(e) => { e.currentTarget.value = ""; }} onChange={(e) => void choose(e.target.files?.[0])} />
    </label>
  );
  const sharable = Boolean(card && navigator.canShare?.({ files: [card.file] }));
  const share = async () => {
    // Only the picture goes: some apps drop it when words come along.
    try { await navigator.share({ files: [card!.file] }); } catch (error) { if ((error as Error).name === "AbortError") return; setStuck(true); setProblem("Sharing did not start. Save the picture and post it from your photos."); }
  };

  return (
    <>
      <button type="button" className="button loud" onClick={() => { dialog.current?.showModal(); if (!card) void make(null); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M6 11.500H5V21h14v-9.500h-1" /></svg>
        Share my outfit
      </button>
      <div ref={hue} hidden>{children}</div>
      <dialog ref={dialog} className="share" aria-labelledby="share-title" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div>
          <header><h2 id="share-title">Share my outfit</h2><button type="button" className="link" onClick={() => dialog.current?.close()}>Close</button></header>
          <div className="card" aria-busy={!card}>{card && <img src={card.url} width={W} height={H} alt={`A card that says ${SAYS}, with ${photo ? "your photo" : "your outfit"} and Hue the chameleon`} />}</div>
          {problem && <p className="error" role="alert">{problem}</p>}
          <div className="row">
            {sharable && <button type="button" className="button" onClick={share}>Share</button>}
            {picker(photo ? "Take another" : "Take a photo", "touch", true)}
            {picker("Choose a photo", "")}
            {/* A phone's share sheet can save the picture too, so this is for everywhere else. */}
            {card && <a className={sharable && !stuck ? "button quiet spare" : "button"} href={card.url} download={FILE}>Save picture</a>}
            {photo && <button type="button" className="link" onClick={() => void make(null)}>Use the drawing</button>}
          </div>
          <p className="small">Your photo stays on this device. Nothing is posted until you choose where.</p>
        </div>
      </dialog>
    </>
  );
}
