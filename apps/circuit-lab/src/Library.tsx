import { useRef, useState } from "react";
import { pins, type Design } from "./model";
import { allGroups as groups, allCircuits as library, boardExamples } from "./boardExamples";
import { obstacle, route } from "./routing";
import { SymbolBody } from "./Symbols";
import { Icon } from "@primer/kit";

function Preview({ d }: { d: Design }) {
  const points = d.parts.flatMap(pins);
  const boxes = d.parts.map(obstacle),
    used: Parameters<typeof route>[3] = [];
  const paths = d.wires.map(([a, b]) =>
    route(points.find((p) => p.key === a)!, points.find((p) => p.key === b)!, boxes, used),
  );
  const scene = [...points, ...used.flat()];
  const left = Math.min(...scene.map((p) => p.x), ...boxes.map((b) => b.left)) - 34;
  const top = Math.min(...scene.map((p) => p.y), ...boxes.map((b) => b.top)) - 24;
  const width = Math.max(...scene.map((p) => p.x), ...boxes.map((b) => b.right)) + 34 - left;
  const height = Math.max(...scene.map((p) => p.y), ...boxes.map((b) => b.bottom)) + 24 - top;
  return (
    <svg viewBox={[left, top, width, height].join(" ")} aria-hidden>
      {paths.map((path, i) => (
        <path key={i} d={path} fill="none" stroke="var(--wire)" strokeWidth="5" />
      ))}
      {d.parts.map((p) => (
        <g key={p.id} transform={`translate(${p.x} ${p.y}) rotate(${p.rot * 90}) scale(1.13)`}>
          <SymbolBody p={p} lit={false} />
        </g>
      ))}
      {points.map((p) => (
        <circle key={p.key} cx={p.x} cy={p.y} r="7" fill="var(--wire)" />
      ))}
    </svg>
  );
}
export function Library({ load }: { load: (d: Design) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [query, search] = useState(""),
    [section, filter] = useState("All");
  const [open, toggle] = useState(false);
  const list = Object.entries(groups).flatMap(([key, items]) =>
    section === "All" || section === key
      ? items.filter(
          (d) =>
            d.parts.length &&
            [d.name, d.hint, key, ...d.parts.map((p) => p.advanced?.preset)]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase().trim()),
        )
      : [],
  );
  function pick(d: Design) {
    modal.current?.close();
    load(d);
  }
  return (
    <>
      <button
        className="browse"
        onClick={() => {
          toggle(true);
          modal.current?.showModal();
        }}
        title="Browse all example circuits"
      >
        <Icon name="book" size={16} />
        Explore {library.length - 1}
      </button>
      <dialog className="library" ref={modal} aria-label="Circuit library" onClose={() => toggle(false)}>
        {open && (
          <>
            <header>
              <div>
                <h2>Circuit library</h2>
                <p>Pick an experiment. Undo restores your previous sheet.</p>
              </div>
              <button onClick={() => pick(groups.Workspace[0])}>Blank sheet</button>
              <button aria-label="Close library" onClick={() => modal.current?.close()}>
                <Icon name="close" />
              </button>
            </header>
            <div className="catalog">
              <input
                aria-label="Find a circuit"
                type="search"
                placeholder="Find a circuit…"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {["All", ...Object.keys(groups).filter((k) => k !== "Workspace")].map((k) => (
                <button key={k} aria-pressed={section === k} onClick={() => filter(k)}>
                  {k}
                </button>
              ))}
            </div>
            <div className="circuit-cards">
              {list.map((d) => (
                <button key={d.name} onClick={() => pick(d)}>
                  <Preview d={d} />
                  <b>
                    {d.name}{" "}
                    {boardExamples.includes(d) && <small className="pcb-project-label">PCB · Models on</small>}
                  </b>
                  <span>{d.hint}</span>
                </button>
              ))}
              {!list.length && <p>No matches. Try another category or search term.</p>}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
