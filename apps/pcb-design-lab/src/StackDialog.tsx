import { useState, useMemo, useEffect, useRef } from "react";
import { check, type Board, length } from "./board";
import { changeStack } from "./routing";
import { stack, dielectrics, colors, layerNames } from "./stack";
import { boardThickness } from "./outline";
export function StackDialog({ b, close, apply }: { b: Board; close: () => void; apply: (b: Board) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    modal.current?.showModal();
  }, []);
  const [layers, set] = useState(b.layers ?? 2),
    [reroute, auto] = useState(true);
  const plan = useMemo(() => changeStack(b, layers, reroute), [b, layers, reroute]);
  const { next, affected } = plan;
  const r = check(next),
    gaps = dielectrics(next);
  return (
    <dialog ref={modal} className="stack-dialog" onCancel={close} aria-label="Layer stack">
      <header className="mech-head">
        <div>
          <small>BOARD SETUP　 /　 {boardThickness(b)} mm</small>
          <h2>Layer stack</h2>
        </div>
        <button aria-label="Close layer stack" onClick={close}>
          ×
        </button>
      </header>
      <div className="toggle">
        {([2, 4] as const).map((n) => (
          <button key={n} aria-pressed={n === layers} onClick={() => set(n)}>
            {n} layers
          </button>
        ))}
      </div>
      <div className="stack-preview">
        {stack(next).map((l, i) => {
          const count = next.routes.flatMap((r) =>
            r.legs.filter((o) => o.layer === l).map((o) => length({ ...r, legs: [o] })),
          );
          return (
            <div key={l}>
              <div className="cu-row" style={{ color: colors[l] }}>
                <b>
                  L{i + 1}　{layerNames[l]}
                </b>
                <span>{count.reduce((a, v) => a + v, 0).toFixed(1)} mm routed</span>
                <b>{b.foil} µm</b>
              </div>
              {gaps[i] !== undefined && (
                <div className="core-row">
                  {i === Math.floor(gaps.length / 2) ? "FR-4 core" : "Prepreg"} · {+gaps[i].toFixed(5)} mm
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p>
        {layers === 4 ? "Both inner layers accept signal and power traces. " : ""}Select a layer to route. To
        switch mid-trace, choose the destination layer, then click the board to place a through via. Plated
        holes span every layer.
      </p>
      {!!affected && (
        <label>
          <input type="checkbox" checked={reroute} onChange={(e) => auto(e.target.checked)} /> Try rerouting{" "}
          {affected} affected traces on the outer layers
        </label>
      )}
      <footer className="mech-foot">
        <div>
          <b>
            {r.viaCount} vias · {r.missing.length} open links
          </b>
          <p>{r.issues.length ? r.issues.length + " issues to review" : "Lab spacing checks passed"}</p>
        </div>
        <button onClick={close}>Cancel</button>
        <button className="cta" disabled={b === next} onClick={() => apply(next)}>
          Apply stack
        </button>
      </footer>
    </dialog>
  );
}
