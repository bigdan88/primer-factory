import { useEffect, useRef } from "react";

// Only a gallery frame can opt into the scripted starting state. Files opened
// directly from the offline kit must behave like ordinary, editable labs.
export const presenting =
  typeof window !== "undefined" &&
  window.self !== window.parent &&
  new URLSearchParams(window.location.search).get("present") === "1";
const query = presenting ? new URLSearchParams(location.search) : undefined;
export const presentationTheme = query?.get("theme");

// A review starts from the supplied samples. Keep edits and lesson progress
// in memory until the presenter changes scenes, even for file:// playback.
function temporaryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  } satisfies Storage;
}
export const labStorage: Storage = (() => {
  if (!presenting && typeof window !== "undefined") {
    try {
      return window.localStorage;
    } catch {
      /* blocked by browser policy */
    }
  }
  const cache = temporaryStorage();
  if (presentationTheme) cache.setItem("hub-theme", presentationTheme);
  return cache;
})();

// file: documents have opaque event origins in Chrome even when
// location.origin reports "file://". Both ends also verify the window.
export function showTarget() {
  return location.protocol === "file:" ? "*" : location.origin;
}
export function showOrigin(origin: string) {
  return origin === location.origin || (location.protocol === "file:" && origin === "null");
}
function tellHost(kind: string, label?: string) {
  const origin = showTarget();
  window.parent.postMessage({ channel: "primer-show", kind, label }, origin);
}
if (presenting) {
  document.documentElement.dataset.presenting = "true";
  document.addEventListener(
    "keydown",
    (e) => {
      tellHost("pause");
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        document.querySelector("dialog[open]") ||
        (e.target instanceof Element && e.target.closest("input,select,textarea,[contenteditable=true]"))
      )
        return;
      const command = ({ PageDown: "next", PageUp: "previous" } as Record<string, string>)[e.key];
      if (command) {
        e.preventDefault();
        e.stopImmediatePropagation();
        tellHost(command);
      }
    },
    true,
  );
  // A subtle click indicator helps an audience follow the pointer.
  document.addEventListener(
    "pointerdown",
    (e) => {
      tellHost("pause");
      if (e.button !== 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const node = document.createElement("span");
      node.style.cssText =
        "position:fixed;pointer-events:none;z-index:2147483646;width:36px;height:36px;border:3px solid #ff8455;box-shadow:0 0 0 2px #fff9;border-radius:50%;left:" +
        (e.clientX - 18) +
        "px;top:" +
        (e.clientY - 18) +
        "px";
      document.body.appendChild(node);
      const anim = node.animate(
        [
          { opacity: 0.95, transform: "scale(.38)" },
          { opacity: 0, transform: "scale(1.55)" },
        ],
        { duration: 520, easing: "ease-out" },
      );
      anim.onfinish = anim.oncancel = () => node.remove();
    },
    true,
  );
}

// The host can request only the one action currently offered by the active
// lab. It never supplies a selector, executable code, user data or settings.
export function useDemoAction(label: string, run: () => void, ready = true) {
  const current = useRef(run);
  current.current = run;
  useEffect(() => {
    if (!presenting || !ready) return;
    function onMessage(e: MessageEvent) {
      if (e.source !== window.parent || !showOrigin(e.origin) || e.data?.channel !== "primer-show") return;
      if (e.data.kind === "check") tellHost("ready", label);
      if (e.data.kind === "run" && label && e.data.label === label && !document.querySelector("dialog[open]"))
        current.current();
    }
    window.addEventListener("message", onMessage);
    tellHost("ready", label);
    return () => window.removeEventListener("message", onMessage);
  }, [label, ready]);
}

// A single, display-ready reading for the session summary. Do not include
// file names, serial numbers, project contents or any instrument addresses.
export function useDemoReading(metric: string, value: string) {
  useEffect(() => {
    if (!presenting || !metric || !value) return;
    const publish = () =>
      window.parent.postMessage({ channel: "primer-show", kind: "reading", metric, value }, showTarget());
    function check(e: MessageEvent) {
      if (
        e.source === window.parent &&
        showOrigin(e.origin) &&
        e.data?.channel === "primer-show" &&
        e.data.kind === "check"
      )
        publish();
    }
    window.addEventListener("message", check);
    publish();
    return () => window.removeEventListener("message", check);
  }, [metric, value]);
}
