import { useEffect, useState } from "react";
import { HUB_URL } from "@primer/kit";
import { FixtureLab } from "./App";

/** Fixture Lab: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useState(false);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  return (
    <div className="lab">
      <header className="lab-head">
        <svg className="lab-logo" viewBox="0 0 40 40" aria-hidden>
          <rect x="5" y="6" width="30" height="5" rx="1.5" fill="none" stroke="var(--ink)" strokeWidth="2" />
          <rect x="7" y="17" width="26" height="3" rx="1" fill="var(--accent)" opacity=".35" />
          {[12, 20, 28].map((x) => <rect key={x} x={x - 1} y="20" width="2" height="9" fill="var(--accent-2)" />)}
          <rect x="5" y="29" width="30" height="6" rx="1.5" fill="var(--ink)" />
        </svg>
        <div>
          <h1>Fixture Lab</h1>
          <p>An Altium board → a bed-of-nails fixture to CNC</p>
        </div>
        <span className="lab-spacer" />
        <a className="hub-link" href={HUB_URL} title="Every demo in one place">All demos</a>
        <button className="lab-theme" onClick={() => setDark(!dark)} title="Light / dark">{dark ? "☀" : "☾"}</button>
      </header>
      <FixtureLab />
    </div>
  );
}
