import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { labStorage, presenting } from "@primer/kit";
import type { Design } from "./model";
import { readDesign } from "./projects";
import { base, geometry, check, type Board } from "../../pcb-design-lab/src/board";
import { reconnect } from "../../pcb-design-lab/src/routing";
import { extent } from "./footprints";
import { propose, signature, syncNetNames, type Proposal } from "../../pcb-design-lab/src/changes";
import { drillSize } from "../../pcb-design-lab/src/outline";
import { routedExamples } from "../../pcb-design-lab/src/routedExamples";
import { layoutSession } from "../../pcb-design-lab/src/Studio";
import {
  decodeLayout,
  newKey,
  readPair,
  writePair,
  validKey,
  workspaceKey,
  type Pair,
} from "../../pcb-design-lab/src/links";

export type Document = Design & { layoutKey?: string };
const incoming = new URLSearchParams(location.hash.slice(1));
const snapshot = incoming.get("layout");
const routed = routedExamples.find((item) => item.id === incoming.get("routed"));
export const fromBoard = snapshot || routed ? newKey() : (incoming.get("board") ?? "");
export const fromPin = fromBoard ? (incoming.get("pin") ?? undefined) : undefined;
let transfer: Pair | undefined;
export function restoreDocument(defaultDesign: Design, saved?: string | null): Document {
  if (fromBoard && validKey(fromBoard)) {
    if (routed && !snapshot) {
      const board = routed.make();
      transfer = { board, source: board.design };
      return { ...board.design, layoutKey: fromBoard };
    }
    const pair = snapshot ? (transfer = decodeLayout(snapshot)) : readPair(labStorage, fromBoard);
    if (pair) return { ...pair.source, layoutKey: fromBoard };
  }
  if (!saved) return { ...defaultDesign, layoutKey: newKey() };
  const local = JSON.parse(saved);
  const key = validKey(local.layoutKey) ? local.layoutKey : newKey();
  const source = readPair(labStorage, key)?.source ?? readDesign(local);
  return { ...source, layoutKey: key };
}
export function useLinkedLayout(
  d: Document,
  selected: string,
  notify: (s: string) => void,
  onExternal: (d: Document) => void,
) {
  const memory = useRef(new Map<string, Board | undefined>());
  const [active, open] = useState(() => {
      if (incoming.get("view") !== "pcb" || !fromBoard || d.layoutKey !== fromBoard) return false;
      const pair = transfer ?? readPair(labStorage, fromBoard);
      return !!pair && !pair.board.legacy && signature(pair.board.design) === signature(d);
    }),
    [proposal, review] = useState<Proposal>(),
    [previous, keep] = useState<Board>();
  const received = useRef<Board>();
  const [stored, saved] = useState(true);
  const [, refresh] = useReducer((x) => x + 1, 0);
  const key = d.layoutKey!;
  const [revision, resetHistory] = useReducer((x) => x + 1, 0);
  const session = useMemo(layoutSession, [key, revision]);
  const read = () => {
    try {
      return readPair(labStorage, key)?.board;
    } catch {
      return;
    }
  };
  if (!memory.current.has(key)) {
    memory.current.set(key, key === fromBoard && transfer ? transfer.board : read());
  }
  const previousBoard = memory.current.get(key);
  const board = useMemo(
    () => (previousBoard && !active ? syncNetNames(previousBoard, d) : previousBoard),
    [previousBoard, active, d],
  );
  useEffect(() => {
    if (!board || !previousBoard || board === previousBoard || memory.current.get(key) !== previousBoard)
      return;
    session.past = session.past.slice(-69).concat({ b: previousBoard, sel: {} });
    session.future = [];
    memory.current.set(key, board);
  }, [key, previousBoard, board, session]);
  const store = (b: Board) => {
    if (memory.current.get(key) === b) return;
    memory.current.set(key, b);
    refresh();
  };
  const attach = (id: string, b: Board) => {
    memory.current.set(id, b);
  };
  const pending = useMemo(
    () => !!board && !!d.parts.length && (board.legacy || signature(board.design) !== signature(d)),
    [board?.design, d],
  );
  useEffect(() => {
    if (!board || !key) return;
    if (received.current === board) {
      received.current = undefined;
      return;
    }
    try {
      writePair(labStorage, key, board, { ...d, focus: selected });
      saved(!presenting && window.localStorage === labStorage);
      if (transfer && key === fromBoard && window.localStorage === labStorage) transfer = undefined;
    } catch {
      saved(false);
    }
  }, [d, board, key]);
  useEffect(() => {
    // A shared link is an immutable starting point. Refresh should resume
    // this browser's independent copy once local persistence is confirmed.
    if (presenting || !board || !stored || (!fromBoard && !incoming.has("circuit"))) return;
    try {
      if (window.localStorage !== labStorage || !labStorage.getItem(workspaceKey(key))) return;
      const hash = "#board=" + key + (active ? "&view=pcb" : "");
      if (location.hash !== hash) history.replaceState(history.state, "", hash);
    } catch {
      /* A restricted browser can keep the original link. */
    }
  }, [key, active, stored, !!board]);
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key !== workspaceKey(key) || !e.newValue) return;
      try {
        const next = readPair(labStorage, key);
        if (!next) return;
        const changedSource =
          JSON.stringify({ ...next.source, focus: "" }) !== JSON.stringify({ ...readDesign(d), focus: "" });
        const changedBoard = JSON.stringify(next.board) !== JSON.stringify(board);
        if (!changedSource && !changedBoard) return;
        // An incoming autosave must never echo an older schematic or board
        // back into the other tab. Keep the current simulation controls.
        received.current = next.board;
        store(next.board);
        keep(undefined);
        review(undefined);
        resetHistory();
        if (changedSource) onExternal({ ...next.source, layoutKey: key });
        if (active && (changedSource || proposal)) {
          open(false);
          notify("This project changed in another tab. Review the latest schematic before continuing.");
        }
      } catch {
        /* A malformed storage event must not replace this project. */
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  });
  useEffect(() => {
    keep(undefined);
    review(undefined);
  }, [key]);
  const start = () => {
    if (!d.parts.length) return;
    try {
      const source = readDesign({ ...d, focus: selected });
      if (!board) store(base(source));
      else if (pending) {
        const plan = propose(board, source);
        if (plan.changes.length || plan.removed) {
          review(plan);
          return;
        }
        store(plan.next);
      } else store({ ...board, design: source });
      open(true);
    } catch (error) {
      notify((error as Error).message);
    }
  };
  const apply = (chosen?: Board) => {
    if (!proposal || !board) return;
    keep(board);
    resetHistory();
    store(chosen ?? proposal.next);
    review(undefined);
    open(true);
  };
  const preview = (d: Design) => {
    if (!board) return;
    const plan = propose(board, d);
    if (plan.changes.length || plan.removed) {
      review(plan);
      return true;
    }
    return false;
  };
  return {
    board,
    stored,
    active,
    pending,
    proposal,
    start,
    apply,
    store,
    attach,
    preview,
    revision,
    session,
    previous,
    close: () => {
      open(false);
      keep(undefined);
    },
    cancel: () => review(undefined),
    forget: () => keep(undefined),
    undo: () => {
      if (previous) store(previous);
      resetHistory();
      open(false);
      keep(undefined);
    },
  };
}

export function LayoutButton({
  active,
  pending,
  disabled,
  start,
}: {
  active: boolean;
  pending: boolean;
  disabled: boolean;
  start: () => void;
}) {
  return (
    <button
      className={"design-pcb" + (pending ? " changed" : "")}
      onClick={start}
      disabled={disabled}
      title={
        disabled
          ? "Place a component to start a board"
          : pending
            ? "Review schematic changes before updating the layout"
            : "Open PCB Design Lab with your parts and nets"
      }
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="2.5" y="3" width="19" height="18" rx="3.2" />
        <path d="M6 17h3l3-3V8M6 7h2m8 10v-4l2-2" />
        <circle cx="12" cy="7" r="1.35" />
        <circle cx="16" cy="17" r="1.35" />
        <circle cx="6" cy="17" r=".65" />
      </svg>
      {pending ? "Update PCB" : active ? "Open PCB" : "Design PCB"} <span aria-hidden="true">→</span>
    </button>
  );
}

function BoardChanges({ plan, board, after }: { plan: Proposal; board: Board; after?: boolean }) {
  const g = useMemo(() => geometry(board), [board]);
  const changed = new Set(plan.changes.filter((c) => c.kind !== "Rewire").map((c) => c.id));
  const hue = after ? "#63f4cb" : "#ff9983";
  const label = after ? "Proposed" : "Current";
  return (
    <figure>
      <figcaption>
        {label} <small>{board.routes.length} traces</small>
      </figcaption>
      <svg
        role="img"
        aria-label={label + " footprints and traces"}
        viewBox={[-1, -1, plan.next.width + 2, plan.next.height + 2].join(" ")}
      >
        <path d={g.edge.path} fillRule="evenodd" fill="#103e42" stroke="#559e97" strokeWidth=".31" />
        {g.holes.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={drillSize(board) / 2}
            fill="#0e2634"
            stroke="#accac1"
            strokeWidth=".38"
          />
        ))}
        {board.routes.map((r, i) =>
          r.legs.map((leg, j) => (
            <polyline
              key={i + "-" + j}
              points={leg.points.map((p) => p.join(",")).join(" ")}
              fill="none"
              strokeWidth={Math.max(0.44, r.width)}
              strokeLinejoin="round"
              strokeLinecap="round"
              stroke={plan.next.routes.includes(r) ? "#8bafc0" : hue}
            />
          )),
        )}
        {g.sites.map((s) => {
          const { w, h } = s.fit ? extent(s.fit.pattern, s.p.rot) : { w: 5, h: 4 };
          const hot = changed.has(s.p.id);
          return (
            <g key={s.p.id} transform={"translate(" + s.x + " " + s.y + ")"}>
              <rect
                x={-w}
                y={-h}
                width={2 * w}
                height={2 * h}
                rx=".54"
                fill={hot ? hue + "30" : "#e1fff70c"}
                stroke={hot ? hue : "#b6d7d1"}
                strokeWidth={hot ? 0.48 : 0.22}
              />
              <text
                y={-h - 0.89}
                fontWeight="700"
                textAnchor="middle"
                fontSize="2.9"
                fill={hot ? hue : "#c2ece7"}
                stroke="#0f3840"
                strokeWidth=".6"
                paintOrder="stroke"
              >
                {s.p.id}
              </text>
            </g>
          );
        })}
        {g.pads.map((p) =>
          p.drill === 0 ? (
            <rect key={p.key} x={p.x - p.w! / 2} y={p.y - p.h! / 2} width={p.w} height={p.h} fill="#ffda93" />
          ) : (
            <circle key={p.key} cx={p.x} cy={p.y} r={(p.w ?? 2) * 0.4} fill="#ffda93" />
          ),
        )}
      </svg>
    </figure>
  );
}

export function ChangeReview({
  plan,
  apply,
  cancel,
  onBoard,
}: {
  plan: Proposal;
  apply: (b: Board) => void;
  cancel: () => void;
  onBoard?: boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [attempt, reroute] = useState(false);
  const board = useMemo(() => (attempt ? reconnect(plan.before, plan.next) : plan.next), [plan, attempt]);
  const report = useMemo(() => check(board), [board]);
  const canReconnect = useMemo(() => {
    const g = geometry(plan.next);
    return plan.before.routes.some(
      (r) => !plan.next.routes.includes(r) && g.node.has(r.from) && g.node.get(r.from) === g.node.get(r.to),
    );
  }, [plan]);
  useEffect(() => {
    modal.current?.showModal();
  }, []);
  return (
    <dialog ref={modal} className="layout-diff" aria-label="Review PCB changes" onCancel={cancel}>
      <header>
        <div>
          <small>{onBoard ? "COMPONENT CHANGE · SCHEMATIC + PCB" : "SCHEMATIC → PCB DESIGN LAB"}</small>
          <h2>Review PCB changes</h2>
        </div>
        <button onClick={cancel} aria-label="Close change review">
          ×
        </button>
      </header>
      <p>
        {plan.next.design.name} · {plan.next.width} × {plan.next.height} mm
      </p>
      <div className="diff-totals">
        <div>
          <b>{plan.next.design.parts.length}</b>Parts
        </div>
        <div>
          <b>{plan.kept}</b>Traces kept
        </div>
        <div data-affected={!!plan.removed}>
          <b>{plan.removed}</b>
          {attempt ? "Traces affected" : "Traces to remove"}
        </div>
      </div>
      <div className="pcb-diff-view">
        <BoardChanges board={plan.before} plan={plan} />
        <BoardChanges board={board} plan={plan} after />
      </div>
      <section>
        {plan.changes.map((row, i) => (
          <div className="diff-row" key={i}>
            <span data-kind={row.kind}>{row.kind}</span>
            <strong>{row.id}</strong>
            <div>
              {row.before && <del>{row.before}</del>}
              {row.after && <b>{row.after}</b>}
            </div>
          </div>
        ))}
      </section>
      <div className="diff-actions">
        {canReconnect && (
          <label>
            <input type="checkbox" checked={attempt} onChange={(e) => reroute(e.target.checked)} />
            Try to reroute affected traces
          </label>
        )}
        <p aria-live="polite">
          Existing parts stay in place. {attempt ? board.routes.length - plan.kept + " traces rerouted. " : ""}
          {report.missing.length
            ? report.missing.length + " open connections. "
            : "All required pads connected. "}
          {report.issues.length > 0 && (
            <b>
              {report.issues[0].title}
              {report.issues.length > 1 ? " and " + (report.issues.length - 1) + " more issues" : ""}. Check the
              layout.
            </b>
          )}
        </p>
      </div>
      <footer>
        <button onClick={cancel}>Cancel</button>
        <button className="design-pcb" onClick={() => apply(board)}>
          {onBoard ? "Update schematic & PCB" : "Apply & open PCB →"}
        </button>
      </footer>
    </dialog>
  );
}
