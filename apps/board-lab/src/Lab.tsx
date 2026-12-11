import { useEffect, useState } from "react";
import type { Layout } from "./App";
import { HUB_URL } from "@primer/kit";
import { BoardLab } from "./App";

/** Board Lab: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useState(false);
  const [layout, setLayout] = useState<Layout>(() => (["board", "both", "schematic"].includes(location.hash.slice(1)) ? location.hash.slice(1) as Layout : "both"));
  useEffect(() => { history.replaceState(null, "", `#${layout}`); }, [layout]);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  return (
    <div className="lab">
      <header className="lab-head">
        <svg className="lab-logo" viewBox="0 0 40 40" aria-hidden>
          <rect x="6" y="20" width="28" height="12" rx="2" transform="skewY(-12)" fill="var(--accent)" opacity=".25" />
          <rect x="6" y="13" width="28" height="12" rx="2" transform="skewY(-12)" fill="none" stroke="var(--ink)" strokeWidth="2" />
          <rect x="12" y="6" width="10" height="7" rx="1.5" transform="skewY(-12)" fill="var(--accent-2)" />
        </svg>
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
        <button className="lab-theme" onClick={() => setDark(!dark)} title="Light / dark">{dark ? "☀" : "☾"}</button>
      </header>
      <BoardLab dark={dark} layout={layout} />
    </div>
  );
}
