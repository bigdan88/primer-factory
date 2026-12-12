import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * A guided tour: a card that walks through the app one element at a time, dimming the rest.
 *
 *   <Tour open={open} onClose={() => setOpen(false)} steps={[
 *     { title: "Welcome", body: "What this app does." },                 // no target: centred
 *     { target: "[data-tour=nav]", title: "Pages", body: "…" },
 *     { target: "[data-tour=run]", before: () => setView("run"), title: "Run", body: "…" },
 *   ]} />
 *
 * `before` runs when the step opens (switch a page, open a panel); the tour then waits up to
 * 1.5 s for the target to appear. A missing target shows the card centred. Keys: → / Enter
 * next, ← back, Escape exits; so do the card's × and "Exit tour" buttons and a click on the dimmed
 * page. The dots jump to any step. The card takes focus so keyboard users start in it.
 */
export interface TourStep {
  /** CSS selector of the element to point at; none: a centred card */
  target?: string;
  title: string;
  body: ReactNode;
  /** runs as the step opens, before looking for the target */
  before?: () => void;
}

export function Tour({ steps, open, onClose, label = "Tour" }: { steps: TourStep[]; open: boolean; onClose: () => void; label?: string }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [cardPos, setCardPos] = useState<{ left: number; top: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = steps[Math.min(i, steps.length - 1)];

  useEffect(() => { if (open) setI(0); }, [open]);

  // run the step's `before`, find its target, keep the spotlight on it
  useEffect(() => {
    if (!open || !step) return;
    step.before?.();
    setRect(null);
    let alive = true, el: Element | null = null, tries = 0;
    const measure = () => { if (alive) setRect(el && el.isConnected ? el.getBoundingClientRect() : null); };
    const look = () => {
      if (!alive) return;
      el = step.target ? document.querySelector(step.target) : null;
      if (!el && step.target && tries++ < 30) { setTimeout(look, 50); return; }
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
      requestAnimationFrame(measure);
    };
    look();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { alive = false; window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [open, i]);

  // place the card beside the target: below, above, right, left, or centred
  useLayoutEffect(() => {
    if (!open || !card.current) return;
    const c = card.current.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, m = 12;
    const clampX = (x: number) => Math.min(W - c.width - 8, Math.max(8, x));
    const clampY = (y: number) => Math.min(H - c.height - 8, Math.max(8, y));
    if (!rect) { setCardPos({ left: (W - c.width) / 2, top: Math.max(8, (H - c.height) / 2) }); return; }
    if (rect.bottom + m + c.height < H) setCardPos({ left: clampX(rect.left), top: rect.bottom + m });
    else if (rect.top - m - c.height > 0) setCardPos({ left: clampX(rect.left), top: rect.top - m - c.height });
    else if (rect.right + m + c.width < W) setCardPos({ left: rect.right + m, top: clampY(rect.top) });
    else if (rect.left - m - c.width > 0) setCardPos({ left: rect.left - m - c.width, top: clampY(rect.top) });
    else setCardPos({ left: (W - c.width) / 2, top: clampY(H - c.height - 16) });
  }, [rect, open, i]);

  useEffect(() => { if (open) card.current?.focus(); }, [open, i]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      else if (e.key === "ArrowRight" || (e.key === "Enter" && document.activeElement === card.current)) { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setI((n) => Math.max(0, n - 1)); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!open || !step) return null;
  const last = i >= steps.length - 1;
  function next() { if (last) onClose(); else setI((n) => n + 1); }
  const pad = 6;
  return (
    <div className="tk-tour" aria-live="polite" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {rect
        ? <div className="tk-tour-hole" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
        : <div className="tk-tour-dim" />}
      <div ref={card} className="tk-tour-card" role="dialog" aria-modal="true" aria-labelledby="tk-tour-title" tabIndex={-1}
        style={cardPos ?? { left: -9999, top: 0 }}>
        <button className="tk-tour-x" onClick={onClose} aria-label={`Exit the ${label.toLowerCase()}`} data-tip="Exit (Esc). Replay it any time.">×</button>
        <div className="tk-tour-count">{label} · {i + 1} of {steps.length}</div>
        <h3 id="tk-tour-title">{step.title}</h3>
        <div className="tk-tour-body">{step.body}</div>
        <div className="tk-tour-row">
          <button className="tk-tour-skip" onClick={onClose}>{last ? "Close" : `Exit ${label.toLowerCase()}`}</button>
          <span className="tk-tour-dots">{steps.map((st, k) => <button key={k} className={k === i ? "on" : ""} onClick={() => setI(k)} aria-label={`Step ${k + 1}: ${st.title}`} aria-current={k === i ? "step" : undefined} data-tip={`${k + 1}. ${st.title}`} />)}</span>
          {i > 0 && <button onClick={() => setI(i - 1)}>Back</button>}
          <button className="tk-tour-next" onClick={next}>{last ? "Done" : "Next"}</button>
        </div>
      </div>
    </div>
  );
}
