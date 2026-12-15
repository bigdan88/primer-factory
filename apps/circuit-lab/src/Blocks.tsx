import {labStorage} from "@primer/kit";
import { useRef, useState, type PointerEvent } from "react";
import { blocks, type Block, type Design } from "./model";
import { PartArt } from "./Symbols";
const key = "circuit-lab:blocks-v1";
function savedBlocks(): Block[] {
  try {
    return JSON.parse(labStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}
export function Blocks({ d, drop }: { d: Design; drop: (b: Block, pos?: { x: number; y: number }) => void }) {
  const [saved, set] = useState(savedBlocks);
  const [name, edit] = useState("");
  const [error, report] = useState("");
  function update(items: Block[]) {
    try {
      labStorage.setItem(key, JSON.stringify(items));
      set(items);
      report("");
      edit("");
    } catch {
      report("Storage full. Remove an old block to save another.");
    }
  }
  const drag = useRef<{ x: number; y: number }>();
  function start(e: PointerEvent) {
    drag.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  return (
    <div className="blocks">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !d.parts.length) return;
          update([
            { name: name.trim(), parts: d.parts, wires: d.wires, hint: "Saved sheet · " + d.parts.length + " parts" },
            ...saved,
          ]);
        }}
      >
        <input
          aria-label="Block name"
          value={name}
          placeholder="Name this sheet"
          onChange={(e) => edit(e.target.value)}
          maxLength={28}
        />
        <button disabled={!d.parts.length || !name.trim()}>Save as block</button>
        {error && <small>{error}</small>}
      </form>
      {[...saved, ...blocks].map((b, i) => (
        <div className="block-card" key={i}>
          <button
            title={"Insert " + b.name}
            aria-label={"Insert " + b.name}
            onPointerDown={start}
            onPointerCancel={() => (drag.current = undefined)}
            onPointerUp={(e) => {
              const o = drag.current;
              drag.current = undefined;
              if (!o) return;
              drop(b, Math.hypot(e.clientX - o.x, e.clientY - o.y) > 6 ? { x: e.clientX, y: e.clientY } : undefined);
            }}
            onClick={(e) => {
              if (!e.detail) drop(b);
            }}
          >
            <span>
              {b.parts.map((p) => (
                <PartArt key={p.id} kind={p.k} />
              ))}
            </span>
            <b>{b.name}</b>
            <small>{b.hint}</small>
          </button>
          {i < saved.length && (
            <button
              type="button"
              aria-label={"Remove saved " + b.name}
              onClick={() => update(saved.filter((_, j) => j !== i))}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
