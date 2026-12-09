import { useEffect, useState } from "react";
import { HUB_URL } from "@primer/kit";
import { BoardLab } from "./App";
import { DeviceLab } from "./DeviceLab";

type Tab = "board" | "device";

/** The CAD Lab shell: one header, two labs (Altium board, STEP device). */
export function Lab() {
  const [tab, setTab] = useState<Tab>(() => (location.hash === "#device" ? "device" : "board"));
  const [dark, setDark] = useState(false);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  useEffect(() => { history.replaceState(null, "", `#${tab}`); }, [tab]);
  return (
    <div className="lab">
      <header className="lab-head">
        <svg className="lab-logo" viewBox="0 0 40 40" aria-hidden>
          <rect x="6" y="20" width="28" height="12" rx="2" transform="skewY(-12)" fill="var(--accent)" opacity=".25" />
          <rect x="6" y="13" width="28" height="12" rx="2" transform="skewY(-12)" fill="none" stroke="var(--ink)" strokeWidth="2" />
          <rect x="12" y="6" width="10" height="7" rx="1.5" transform="skewY(-12)" fill="var(--accent-2)" />
        </svg>
        <div>
          <h1>CAD Lab</h1>
          <p>Open real CAD files · explode · cut · explain</p>
        </div>
        <nav className="seg lab-tabs">
          <button className={tab === "board" ? "on" : ""} onClick={() => setTab("board")}>Board · Altium</button>
          <button className={tab === "device" ? "on" : ""} onClick={() => setTab("device")}>Device · STEP</button>
        </nav>
        <a className="hub-link" href={HUB_URL} title="Every demo in one place">All demos</a>
        <button className="lab-theme" onClick={() => setDark(!dark)} title="Light / dark">{dark ? "☀" : "☾"}</button>
      </header>
      {tab === "board" ? <BoardLab dark={dark} /> : <DeviceLab />}
    </div>
  );
}
