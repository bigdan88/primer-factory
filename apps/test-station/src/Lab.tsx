import { useEffect, useState } from "react";
import { HUB_URL } from "@primer/kit";
import { TestStation } from "./App";

export type View = "project" | "run" | "sequence" | "wiring" | "bench" | "bringup" | "history";

/** Test Station: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useState(false);
  const [view, setView] = useState<View>(() => (["project", "run", "sequence", "wiring", "bench", "bringup", "history"].includes(location.hash.slice(1)) ? location.hash.slice(1) as View : "run"));
  useEffect(() => { history.replaceState(null, "", `#${view}`); }, [view]);
  // operator mode survives a reload: only the PIN unlocks it
  const [locked, setLocked] = useState(() => localStorage.getItem("ts.op.locked") === "1");
  useEffect(() => { localStorage.setItem("ts.op.locked", locked ? "1" : "0"); if (locked) setView("run"); }, [locked]);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  return (
    <div className="lab">
      <header className="lab-head">
        <svg className="lab-logo" viewBox="0 0 40 40" aria-hidden>
          <rect x="4" y="8" width="20" height="16" rx="2" fill="none" stroke="var(--ink)" strokeWidth="2" />
          <path d="M8 19l4-5 3 3 5-6" fill="none" stroke="var(--accent-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="27" y="8" width="9" height="16" rx="2" fill="var(--accent)" opacity=".3" />
          <path d="M14 24v6M31 24v6M6 32h28" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <div>
          <h1>Test Station</h1>
          <p>Power · measure · talk UART · pass or fail</p>
        </div>
        <span className="lab-spacer" />
        {locked ? <span className="ts-badge op">Operator mode</span> : <nav className="seg lab-layout" aria-label="Page">
          {([["project", "Project"], ["run", "Run"], ["sequence", "Sequence"], ["wiring", "Wiring"], ["bench", "Bench"], ["bringup", "Bring-up"], ["history", "History"]] as [View, string][]).map(([k, label]) => (
            <button key={k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{label}</button>
          ))}
        </nav>}
        {!locked && <a className="hub-link" href={HUB_URL} title="Every demo in one place">All demos</a>}
        <button className="lab-theme" onClick={() => setDark(!dark)} title="Light / dark">{dark ? "☀" : "☾"}</button>
      </header>
      <TestStation view={view} setView={setView} locked={locked} setLocked={setLocked} />
    </div>
  );
}
