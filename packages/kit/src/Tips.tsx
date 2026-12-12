import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Hover and focus explanations for any element with a `data-tip` attribute:
 *
 *   <button data-tip="Runs every check in order, asking before anything you need to wire.">Run all</button>
 *
 * Mount one <TipLayer /> per app. It shows the tip after a short hover, at once when the
 * keyboard (Tab) moves focus to the element, hides it on Escape, scroll or click, and links it with aria-describedby so screen
 * readers announce it too. Touch taps don't show tips (they would hide what was tapped).
 */
export function TipLayer({ delay = 400 }: { delay?: number }) {
  const [tip, setTip] = useState<{ text: string; rect: DOMRect } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const timer = useRef<number>();

  useEffect(() => {
    const find = (e: Event) => (e.target instanceof Element ? (e.target.closest("[data-tip]") as HTMLElement | null) : null);
    const hide = () => {
      window.clearTimeout(timer.current);
      if (target.current) target.current.removeAttribute("aria-describedby");
      target.current = null;
      setTip(null);
    };
    const show = (el: HTMLElement, wait: number) => {
      const text = el.dataset.tip;
      if (!text) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        if (!el.isConnected) return;
        if (target.current && target.current !== el) target.current.removeAttribute("aria-describedby");
        target.current = el;
        el.setAttribute("aria-describedby", "tk-tip");
        setTip({ text, rect: el.getBoundingClientRect() });
      }, wait);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = find(e);
      if (el && el !== target.current) show(el, delay);
      else if (!el) hide();
    };
    // focus shows a tip only when the user moved focus with the keyboard, not when the app focused a box itself
    let byKeyboard = false;
    const focus = (e: FocusEvent) => { const el = find(e); if (el && byKeyboard) show(el, 0); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") hide(); if (e.key === "Tab") byKeyboard = true; };
    const pointer = () => { byKeyboard = false; hide(); };
    document.addEventListener("pointerover", over);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerover", over);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", pointer);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      window.clearTimeout(timer.current);
    };
  }, [delay]);

  // place it above the target, or below when there's no room; keep it on screen
  useLayoutEffect(() => {
    if (!tip || !box.current) { setPos(null); return; }
    const b = box.current.getBoundingClientRect(), r = tip.rect, m = 8;
    const below = r.top - b.height - m < 4;
    const left = Math.min(window.innerWidth - b.width - 6, Math.max(6, r.left + r.width / 2 - b.width / 2));
    setPos({ left, top: below ? r.bottom + m : r.top - b.height - m, below });
  }, [tip]);

  if (!tip) return null;
  return (
    <div id="tk-tip" role="tooltip" ref={box} className={`tk-tip ${pos?.below ? "below" : ""}`}
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}>{tip.text}</div>
  );
}
