import { part, type Kind, type Part } from "./model.ts";
import { validPart } from "./projects.ts";
import type { Advanced } from "./parameters.ts";

// Never transfer board placement, wiring, faults, analysis overrides or source
// frequency with a preset. The project keeps a copy of the numerical settings.
export type SavedModel = { k: Kind; v: number; advanced: Advanced & { nickname: string } };
export function makeSaved(p: Part, name: string): SavedModel {
  if (!p.advanced?.enabled) throw Error("Enable additional parameters first.");
  const { k, v, advanced } = validPart({
    ...part(p.k, "X1", 0, 0, 0, p.v),
    advanced: { ...p.advanced, nickname: name.trim() },
  });
  if (!advanced?.nickname) throw Error("Enter a preset name.");
  return { k, v, advanced: { ...advanced, nickname: advanced.nickname } };
}
export function loadSaved(p: Part, saved: SavedModel, keep = false): Part {
  if (p.k !== saved.k) throw Error("Choose a preset for this type of part.");
  const { v, advanced } = makeSaved({ ...p, v: saved.v, advanced: saved.advanced }, saved.advanced.nickname);
  return { ...p, v: keep || ["sw", "pwm", "triac", "photo"].includes(p.k) ? p.v : v, advanced };
}
export function savedList(raw: string | null, k: Kind): SavedModel[] {
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw Error("Preset collection unavailable.");
  return data.map((row) => {
    if (!row || row.k !== k || typeof row.advanced?.nickname !== "string") throw Error("Incompatible preset.");
    return makeSaved(row, row.advanced.nickname);
  });
}
