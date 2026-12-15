import "@primer/kit/src/cad.css"
import { useEffect, useState } from "react";
import type { Layout } from "./App";
import { GalleryMark, useGalleryTheme, ThemeButton, HUB_URL } from "@primer/kit";
import { BoardLab } from "./App";

/** Board Lab: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useGalleryTheme();
  const [layout, setLayout] = useState<Layout>(() => (["board", "both", "schematic"].includes(location.hash.slice(1)) ? location.hash.slice(1) as Layout : "both"));
  useEffect(() => { history.replaceState(null, "", `#${layout}`); }, [layout]);
  return (
    <div className="lab" data-demo="board-lab">
      <header className="lab-head">
        <GalleryMark slug="board-lab" />
        <div>
          <h1>Board Lab</h1>
          <p>An Altium board and its schematic · tour · trace · cross-probe</p>
        </div>
        <span className="lab-spacer" />
        <nav className="seg lab-layout" aria-label="Layout">
          {([["board", "Board"], ["both", "Side by side"], ["schematic", "Schematic"]] as [Layout, string][]).map(([k, label]) => (
            <button key={k} className={layout === k ? "on" : ""} onClick={() => setLayout(k)}>{label}</button>
          ))}
        </nav>
        <a className="hub-link" href={HUB_URL} title="Every demo in one place">All demos</a>
        <ThemeButton dark={dark} change={setDark} />
      </header>
      <BoardLab dark={dark} layout={layout} />
    </div>
  );
}
