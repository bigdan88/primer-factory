// Equal labels need not be the same electrical node. Never turn a duplicate
// display name into an accidental short in the receiving CAD program.
export function exportNames(names: string[]) {
  const used = new Set<string>();
  return names.map((label, i) => {
    const root = label.replace(/[\x00-\x1f\x7f]/g, " ").trim() || "Net-" + (i + 1);
    let name = root;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = root + "_" + n;
    used.add(name.toLowerCase());
    return name;
  });
}

// Altium binary parameter fields are pipe-delimited single-byte text.
// Normalize before disambiguation so unrelated nets cannot coalesce.
export function altiumText(s: string) {
  return s
    .replace(/Ω/g, "ohm")
    .replace(/µ/g, "u")
    .replace(/π/g, "Pi")
    .replace(/°/g, " deg")
    .replace(/×/g, "x")
    .replace(/[–−]/g, "-")
    .replace(/[^\x20-\x7e]|[|]/g, " ");
}
export const altiumNames = (names: string[]) =>
  exportNames(names.map((n) => altiumText(n).trim().slice(0, 230)));
