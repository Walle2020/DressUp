import type { Garment } from "@/lib/db/schema";
import { COLOR_KEYS, FORMALITY_LABELS, KIND_KEYS, KINDS, PATTERN_KEYS, PATTERNS } from "@/lib/wardrobe";
import { GarmentForm } from "./client";

const WARMTH = ["None", "Light", "Medium-light", "Warm", "Very warm", "Deep winter"];
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** With no garment this adds one; warmth and dress level then default from the type. */
export function GarmentFields({ garment }: { garment?: Garment }) {
  return (
    <GarmentForm>
      {garment && <input type="hidden" name="id" value={garment.id} />}
      <label className="field">Name<input name="name" required maxLength={80} defaultValue={garment?.name} /></label>
      <div className="fields">
        <label className="field">Type
          <select name="kind" defaultValue={garment?.kind ?? "shirt"}>
            {KIND_KEYS.map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}
          </select>
        </label>
        <label className="field">Color
          <select name="color" defaultValue={garment?.color ?? "navy"}>
            {COLOR_KEYS.map((c) => <option key={c} value={c}>{capital(c)}</option>)}
          </select>
        </label>
        <label className="field">Pattern
          <select name="pattern" defaultValue={garment?.pattern ?? "plain"}>
            {PATTERN_KEYS.map((p) => <option key={p} value={p}>{PATTERNS[p]}</option>)}
          </select>
        </label>
        <label className="field">Brand (optional)<input name="brand" maxLength={60} defaultValue={garment?.brand ?? ""} /></label>
        <label className="field">Dress level
          <select name="formality" defaultValue={garment?.formality ?? ""}>
            {!garment && <option value="">Usual for the type</option>}
            {garment && !Number.isInteger(garment.formality) && (
              <option value={garment.formality}>Between {FORMALITY_LABELS[Math.floor(garment.formality)].toLowerCase()} and {FORMALITY_LABELS[Math.ceil(garment.formality)].toLowerCase()}</option>
            )}
            {Object.entries(FORMALITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="field">Warmth
          <select name="warmth" defaultValue={garment?.warmth ?? ""}>
            {!garment && <option value="">Usual for the type</option>}
            {garment && !Number.isInteger(garment.warmth) && <option value={garment.warmth}>Between {WARMTH[Math.floor(garment.warmth)].toLowerCase()} and {WARMTH[Math.ceil(garment.warmth)].toLowerCase()}</option>}
            {WARMTH.map((l, v) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <label className="check"><input type="checkbox" name="waterproof" defaultChecked={garment?.waterproof} /> Waterproof</label>
      <label className="check"><input type="checkbox" name="everyday" defaultChecked={garment?.everyday ?? true} /> Suggest it in daily outfits</label>
      <div><button className="button">{garment ? "Save changes" : "Add to wardrobe"}</button></div>
    </GarmentForm>
  );
}
