"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { cutGarment } from "@/lib/cutout";

export interface Uncut { id: string; src: string; plain: boolean }

const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite";
const CLOTHES = 4; // Its groups are background, hair, body, face, clothes and other.
const queue: Uncut[] = [];
const seen = new Set<string>();
let busy = false;

async function loadSegmenter() {
  const { ImageSegmenter } = await import("@mediapipe/tasks-vision");
  return ImageSegmenter.createFromOptions(
    { wasmLoaderPath: "/cutter/vision_wasm_internal.js", wasmBinaryPath: "/cutter/vision_wasm_internal.wasm" },
    { baseOptions: { modelAssetPath: MODEL, delegate: "CPU" }, runningMode: "IMAGE", outputCategoryMask: false, outputConfidenceMasks: true },
  );
}

async function cut(segmenter: Awaited<ReturnType<typeof loadSegmenter>>, { src, plain }: Uncut): Promise<Blob | null> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  const [w, h] = [canvas.width = image.naturalWidth, canvas.height = image.naturalHeight];
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const result = segmenter.segment(canvas);
  const mask = result.confidenceMasks?.[CLOTHES];
  const clothes = mask && mask.width === w && mask.height === h ? mask.getAsFloat32Array().slice() : null;
  result.close();
  const pixels = context.getImageData(0, 0, w, h);
  const found = clothes && cutGarment(pixels.data, clothes, w, h, plain);
  if (!found) return null;
  for (let i = 0; i < w * h; i++) pixels.data[i * 4 + 3] = found.alpha[i];
  const { box } = found;
  canvas.width = box.width;
  canvas.height = box.height;
  context.putImageData(pixels, -box.x, -box.y);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** Works through the queue whichever page is open, and returns how many came out well. */
async function work(): Promise<number> {
  let saved = 0;
  const segmenter = await loadSegmenter();
  for (let item = queue.shift(); item; item = queue.shift()) {
    // One picture that will not open must not stop the rest.
    const picture = await cut(segmenter, item).catch(() => undefined);
    if (picture === undefined) continue;
    const reply = await fetch(item.src, { method: "PUT", body: picture ?? "" }).catch(() => null);
    if (reply?.ok && picture) saved++;
    await new Promise((next) => setTimeout(next, 30)); // Lets the page answer a tap in between.
  }
  segmenter.close();
  return saved;
}

/** Lifts garments out of the owner's photos, on their own device, and saves the result. Until then, and wherever it fails, they see a drawing. */
export function Cutouts({ items }: { items: Uncut[] }) {
  const router = useRouter();
  useEffect(() => {
    for (const item of items) if (!seen.has(item.src)) { seen.add(item.src); queue.push(item); }
    if (busy || !queue.length) return;
    busy = true;
    work()
      .then((saved) => { if (saved) router.refresh(); })
      .catch((error) => console.warn("Pictures could not be cut out on this device", error))
      .finally(() => { busy = false; });
  }, [items, router]);
  return null;
}
