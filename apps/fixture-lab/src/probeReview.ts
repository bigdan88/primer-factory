import type { Probe, Key } from "./fixture";
import type { Pt } from "../../board-lab/src/altium";

export function closestPair(probes: Probe[], selected?: Key | null) {
  let minimum = Infinity,
    pair: { a: Probe; b: Probe; mm: number } | undefined;
  for (let i = 0; i < probes.length; i++) {
    const a = probes[i];
    if (selected && a.key !== selected) continue;
    for (let j = selected ? 0 : i + 1; j < probes.length; j++) {
      if (i === j) continue;
      const b = probes[j];
      const mm = Math.hypot(a.f[0] - b.f[0], a.f[1] - b.f[1]);
      if (mm < minimum) {
        minimum = mm;
        pair = { a, b, mm };
      }
    }
  }
  return pair;
}

// Keep text in its own box. For large fixtures only the selected area
// needs labels, while all the pads remain available as click targets.
export function callouts(probes: Pick<Probe, "at" | "key" | "label">[], pick: Key | null) {
  const items: { key: string; label: string; from: Pt; at: Pt; width: number }[] = [];
  const shown = probes
    .slice()
    .sort((a, b) => Number(b.key === pick) - Number(a.key === pick))
    .slice(0, 120);
  for (const p of shown) {
    const [x, y] = p.at;
    const width = Math.max(6, Math.min(20, p.label.length * 1.23 + 2.4));
    let placed = false;
    for (const offset of [2.8, -2.8, 5.6, -5.6, 8.4, -8.4]) {
      for (const side of [1, -1]) {
        const at: Pt = [x + (width / 2 + 1.8) * side, y + offset];
        if (
          items.some(
            (t) => Math.abs(at[0] - t.at[0]) < (t.width + width) / 2 + 0.45 && Math.abs(at[1] - t.at[1]) < 3.65,
          )
        )
          continue;
        if (shown.some((t) => Math.abs(at[0] - t.at[0]) < width / 2 + 1.1 && Math.abs(at[1] - t.at[1]) < 2.65))
          continue;
        items.push({
          from: p.at,
          at,
          width,
          key: p.key,
          label: p.label.length > 14 ? p.label.slice(0, 13) + "…" : p.label,
        });
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  return items;
}
