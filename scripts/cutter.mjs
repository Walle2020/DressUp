// Puts the on-device image reader where the browser can load it. The files are large, so they are copied at build time, not committed.
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("public/cutter", { recursive: true });
for (const file of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) await copyFile(`node_modules/@mediapipe/tasks-vision/wasm/${file}`, `public/cutter/${file}`);
