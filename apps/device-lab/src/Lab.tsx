import { useEffect, useState } from "react";
import { HUB_URL } from "@primer/kit";
import { DeviceLab } from "./DeviceLab";

/** Device Lab: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useState(false);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  return (
    <div className="lab">
      <header className="lab-head">
        <svg className="lab-logo" viewBox="0 0 40 40" aria-hidden>
          <rect x="8" y="22" width="24" height="10" rx="2" fill="var(--accent)" opacity=".25" />
          <rect x="8" y="12" width="24" height="10" rx="2" fill="none" stroke="var(--ink)" strokeWidth="2" />
          <rect x="8" y="4" width="24" height="5" rx="1.5" fill="var(--accent-2)" />
        </svg>
        <div>
          <h1>Device Lab</h1>
          <p>Open a STEP assembly · take it apart · cut it open</p>
        </div>
        <span className="lab-spacer" />
        <a className="hub-link" href={HUB_URL} title="Every demo in one place">All demos</a>
        <button className="lab-theme" onClick={() => setDark(!dark)} title="Light / dark">{dark ? "☀" : "☾"}</button>
      </header>
      <DeviceLab />
    </div>
  );
}
