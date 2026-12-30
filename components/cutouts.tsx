"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { HueAtWork } from "@/components/working";
import { cutGarment, type Worn } from "@/lib/cutout";

export interface Uncut { id: string; src: string; plain: boolean; worn: Worn }

const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite";
const [SKIN, CLOTHES] = [2, 4]; // Its groups are background, hair, body, face, clothes and other.
const queue: Uncut[] = [];
const seen = new Set<string>();
/** Photos this device could not work on. */
export const uncuttable = new Set<string>();
let busy = false;
/** How many are left, for whichever page is showing. */
let left = 0;
const listeners = new Set<() => void>();
const tell = (n: number) => { left = n; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const useCutting = () => useSyncExternalStore(subscribe, () => left, () => 0) > 0;

async function loadSegmenter() {
  const { ImageSegmenter } = await import("@mediapipe/tasks-vision");
  return ImageSegmenter.createFromOptions(
    { wasmLoaderPath: "/cutter/vision_wasm_internal.js", wasmBinaryPath: "/cutter/vision_wasm_internal.wasm" },
    { baseOptions: { modelAssetPath: MODEL, delegate: "CPU" }, runningMode: "IMAGE", outputCategoryMask: false, outputConfidenceMasks: true },
  );
}

async function cut(segmenter: Awaited<ReturnType<typeof loadSegmenter>>, { src, plain, worn }: Uncut): Promise<Blob | null> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  const [w, h] = [canvas.width = image.naturalWidth, canvas.height = image.naturalHeight];
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const result = segmenter.segment(canvas);
  const [skin, clothes] = [SKIN, CLOTHES].map((group) => {
    const mask = result.confidenceMasks?.[group];
    return mask && mask.width === w && mask.height === h ? mask.getAsFloat32Array().slice() : null;
  });
  result.close();
  const pixels = context.getImageData(0, 0, w, h);
  const found = clothes && skin && cutGarment(pixels.data, clothes, skin, w, h, plain, worn);
  if (!found) return null;
  for (let i = 0; i < w * h; i++) pixels.data[i * 4 + 3] = found.alpha[i];
  const { box } = found;
  canvas.width = box.width;
  canvas.height = box.height;
  context.putImageData(pixels, -box.x, -box.y);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** Works through the queue whichever page is open, and returns how many were settled either way. */
async function work(): Promise<number> {
  let saved = 0;
  const segmenter = await loadSegmenter();
  for (let item = queue.shift(); item; item = queue.shift()) {
    tell(queue.length + 1);
    // One picture that will not open must not stop the rest.
    const picture = await cut(segmenter, item).catch(() => undefined);
    if (picture === undefined) { uncuttable.add(item.id); continue; }
    const reply = await fetch(item.src, { method: "PUT", body: picture ?? "" }).catch(() => null);
    if (reply?.ok) saved++;
    else uncuttable.add(item.id);
    await new Promise((next) => setTimeout(next, 30)); // Lets the page answer a tap in between.
  }
  segmenter.close();
  return saved;
}

/** Lifts garments out of the owner's photos, on their own device, and saves the result. Until then, and whenever the result is not a whole garment, they see a drawing. */
export function Cutouts({ items, quiet }: { items: Uncut[]; quiet?: boolean }) {
  const router = useRouter();
  const waiting = useSyncExternalStore(subscribe, () => left, () => 0);
  useEffect(() => {
    for (const item of items) if (!seen.has(item.src)) { seen.add(item.src); queue.push(item); }
    if (busy || !queue.length) return;
    busy = true;
    tell(queue.length);
    work()
      .then((saved) => { if (saved) router.refresh(); })
      .catch((error) => {
        for (const item of items) uncuttable.add(item.id);
        console.warn("Pictures could not be cut out on this device", error);
      })
      .finally(() => { busy = false; queue.length = 0; tell(0); });
  }, [items, router]);
  if (quiet || !waiting) return null;
  return <p className="tidying" role="status"><HueAtWork />Lifting your clothes out of your photos. {waiting} to go.</p>;
}
