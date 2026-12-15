import {labStorage} from "./presentation";
import { useState, useEffect, type ReactNode } from "react";
import { Artwork } from "./Artwork";

export function GalleryMark({ slug, fallback }: { slug: string; fallback?: ReactNode }) {
  return (
    <span className="gallery-mark" data-demo={slug} aria-hidden="true">
      <Artwork slug={slug} fallback={fallback} />
    </span>
  );
}

export function prefersDark() {
  const saved = labStorage.getItem("hub-theme");
  return saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}
export function useGalleryTheme() {
  const [dark, set] = useState(prefersDark);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  return [
    dark,
    (next: boolean) => {
      labStorage.setItem("hub-theme", next ? "dark" : "light");
      set(next);
    },
  ] as const;
}
export function ThemeButton({ dark, change }: { dark: boolean; change: (v: boolean) => void }) {
  const label = dark ? "Use light mode" : "Use dark mode";
  return (
    <button className="gallery-theme" onClick={() => change(!dark)} title={label} aria-label={label}>
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.9"
      >
        <path
          d={
            dark
              ? "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"
              : "M21 14a9.3 9.3 0 0 1-11-11 9.3 9.3 0 1 0 11 11Z"
          }
        />
      </svg>
    </button>
  );
}
