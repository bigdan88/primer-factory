import { readDesign, saveFile, readFile } from "../../circuit-lab/src/projects.ts";
import type { Design } from "../../circuit-lab/src/model.ts";
import { openBoard, saveBoard } from "./files.ts";
import { signature } from "./changes.ts";
import type { Board } from "./board.ts";

const prefix = "pcb-design-lab:workspace:";
export type Pair = { board: Board; source: Design };
export const newKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, "0")).join("");
export const validKey = (key: unknown): key is string => typeof key === "string" && /^[a-f0-9]{24}$/.test(key);
export function workspaceKey(key: string) {
  if (!validKey(key)) throw Error("Invalid workspace.");
  return prefix + key;
}
export function readPair(store: Storage, key: string): Pair | undefined {
  const s = store.getItem(workspaceKey(key));
  if (!s) return;
  const board = openBoard(s);
  const source = readDesign(JSON.parse(s).source ?? board.design);
  return { board, source };
}
export function writePair(store: Storage, key: string, board: Board, source: Design) {
  const next = JSON.stringify({
    format: "pcb-design-lab",
    version: board.legacy ? 1 : 2,
    board,
    source: readDesign(source),
    updated: Date.now(),
  });
  store.setItem(workspaceKey(key), next);
}
export function listPairs(store: Storage) {
  const rows: { key: string; name: string; time: number; count: number; traces: number }[] = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k?.startsWith(prefix)) continue;
      const key = k.slice(prefix.length);
      if (!validKey(key)) continue;
      try {
        const { board, updated } = JSON.parse(store.getItem(k)!);
        if (typeof board?.design?.name === "string" && Number.isFinite(updated))
          rows.push({
            key,
            name: board.design.name,
            time: updated,
            count: board.design.parts.length,
            traces: board.routes.length,
          });
      } catch {
        /* Other valid workspaces remain available. */
      }
    }
  } catch {
    /* Storage blocked. Files still work. */
  }
  return rows.sort((a, b) => b.time - a.time);
}

// Portable projects contain a snapshot, never a key to somebody else's
// local autosave. Old Circuit Lab readers can still read the schematic.
export function savePair(d: Design, board?: Board) {
  if (!board) return saveFile(d);
  const source = readDesign(d);
  const same = signature(source) === signature(board.design);
  const snapshot = { ...board, design: same ? source : { ...board.design, name: source.name } };
  return JSON.stringify(
    { format: "circuit-lab", version: 2, design: source, layout: JSON.parse(saveBoard(snapshot)) },
    null,
    2,
  );
}
export function readPairFile(raw: string): { source: Design; board?: Board } {
  if (raw.length > 1e6) throw Error("Use a project below 1 MB.");
  const doc = JSON.parse(raw);
  if (doc?.format === "pcb-design-lab") {
    const board = openBoard(raw);
    return { source: readDesign(doc.source ?? board.design), board };
  }
  const source = readFile(JSON.stringify({ format: doc?.format, version: doc?.version, design: doc?.design }));
  if (!doc.layout) return { source };
  if (doc.layout.format !== "pcb-design-lab") throw Error("Invalid embedded board.");
  return { source, board: openBoard(JSON.stringify(doc.layout)) };
}

// Local file pages can have separate storage areas. Transfer an independent
// copy to the sibling app in a URL fragment when storage can't be shared.
export function encodeLayout(b: Board, source = b.design) {
  const compact = JSON.stringify(JSON.parse(savePair(source, b)));
  const bytes = new TextEncoder().encode(compact);
  let data = "";
  for (const byte of bytes) data += String.fromCharCode(byte);
  return btoa(data).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
export function decodeLayout(encoded: string): Pair {
  if (encoded.length > 1400000) throw Error("Layout link is too large.");
  const bytes = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
  const { source, board } = readPairFile(
    new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0))),
  );
  if (!board) throw Error("Missing board layout.");
  return { source, board };
}
