import { useEffect, useMemo, useState } from "react";
import { HUB_URL, TipLayer, Tour, type TourStep } from "@primer/kit";
import { TestStation } from "./App";
import { NAV_TIPS, TIP } from "./tips";
import type { FlowStep } from "./workflow";

export type View = "project" | "run" | "sequence" | "wiring" | "bench" | "bringup" | "history";

/** The pages, in the order a new station is set up. */
const PAGES: [View, string][] = [["project", "Project"], ["sequence", "Sequence"], ["wiring", "Wiring"], ["bench", "Bench"], ["bringup", "Bring-up"], ["run", "Run"], ["history", "History"]];

/** Test Station: one header, one lab. */
export function Lab() {
  const [dark, setDark] = useState(false);
  const [view, setView] = useState<View>(() => (PAGES.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) as View : "run"));
  useEffect(() => { history.replaceState(null, "", `#${view}`); }, [view]);
  // operator mode survives a reload: only the PIN unlocks it
  const [locked, setLocked] = useState(() => localStorage.getItem("ts.op.locked") === "1");
  useEffect(() => { localStorage.setItem("ts.op.locked", locked ? "1" : "0"); if (locked) setView("run"); }, [locked]);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  const [flow, setFlow] = useState<FlowStep[]>([]);
  // the tour opens by itself on the first visit
  const [tour, setTour] = useState(() => !localStorage.getItem("ts.tour.seen") && localStorage.getItem("ts.op.locked") !== "1");
  const closeTour = () => { setTour(false); localStorage.setItem("ts.tour.seen", "1"); };
  const steps = useMemo(() => tourSteps(setView), []);
  // "?" opens the tour from anywhere, unless you're typing
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if ((e.key === "?" || (e.key === "/" && e.shiftKey)) && !e.ctrlKey && !e.metaKey && !e.altKey && !locked && !(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable)) { e.preventDefault(); setTour(true); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [locked]);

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
        {locked ? <span className="ts-badge op">Operator mode</span> : <nav className="seg lab-layout" aria-label="Page" data-tour="nav">
          {PAGES.map(([k, label]) => {
            const f = flow.find((x) => x.view === k);
            const flag = f && (f.state === "todo" || f.state === "warn") && k !== "run" ? f.state : "";
            return (
              <button key={k} className={view === k ? "on" : ""} onClick={() => setView(k)}
                data-tip={`${NAV_TIPS[k]}${f ? ` Now: ${f.detail}.` : ""}`}>
                {label}{flag && <i className={`ts-navdot ${flag}`} aria-label={f!.detail} />}
              </button>
            );
          })}
        </nav>}
        {!locked && <button className="ts-tourbtn" data-tour="tour" data-tip={TIP.tour} onClick={() => setTour(true)}><i aria-hidden>?</i>Tour</button>}
        {!locked && <a className="hub-link" href={HUB_URL} data-tip="Every demo in one place">All demos</a>}
        <button className="lab-theme" onClick={() => setDark(!dark)} aria-label="Light or dark theme" data-tip="Light / dark">{dark ? "☀" : "☾"}</button>
      </header>
      <TestStation view={view} setView={setView} locked={locked} setLocked={setLocked} onFlow={setFlow} onTour={() => setTour(true)} />
      <Tour open={tour && !locked} onClose={closeTour} steps={steps} label="Tour" />
      <TipLayer />
    </div>
  );
}

function tourSteps(go: (v: View) => void): TourStep[] {
  return [
    { title: "Welcome to Test Station", body: <><p>It runs a production test on a board from the browser: power it, measure every test point, talk to its firmware over UART, and say PASS or FAIL.</p><p>Everything runs on a <b>simulated bench</b> until you connect instruments, so you can try it all now.</p><p className="dim">Exit with × or Esc whenever you like; the Tour button brings it back.</p></> },
    { target: "[data-tour=nav]", title: "Pages, in setup order", body: <><p>Left to right is the order you set up a new station: Project, Sequence, Wiring, Bench, Bring-up, then Run and History.</p><p>A dot on a page means something there needs you. Hover any page for what it's for.</p></> },
    { target: "[data-tour=project]", title: "The project", body: <p>One project per product. Switch here; its fixture, sequence, bench settings and history come with it. The build (PB1… MP) and board version are recorded on every run.</p> },
    { target: "[data-tour=setup]", title: "What's left to do", body: <p>This checklist follows your setup: ✓ done, <b>!</b> needs attention, a number still to do, ~ simulated. Click any step to go there.</p> },
    { target: ".ts-project > section:first-child", before: () => go("project"), title: "Project page", body: <p>Create projects, and move to the next build when it arrives (PB2 → PB3 or FOT). History compares yield by build.</p> },
    { target: ".ts-edit li.measure", before: () => go("sequence"), title: "Sequence", body: <p>The steps run on every board. Each measure step, like this one, has limits; a reading outside them fails the board. The first sequence is built from the fixture, so it already measures every probe.</p> },
    { target: ".ts-wire-top > section:first-child", before: () => go("wiring"), title: "Wiring", body: <p>The interface board between the fixture and the instruments. Here you give each probe a role; the page then draws the pinout, a wire list and a KiCad netlist. Problems show here before you build anything.</p> },
    { target: ".ts-cards > section:first-child", before: () => go("bench"), title: "Bench", body: <p>One card per instrument: pick how it's reached, <b>sim</b>, LAN through the bridge, or USB serial. Calibration for each meter channel is further down.</p> },
    { target: ".ts-kits", before: () => go("bringup"), title: "Bring-up", body: <p>Pick a hardware kit, then check each instrument with no board on the fixture. It asks before anything you need to wire, and keeps the supply at a few volts.</p> },
    { target: ".ts-banner", before: () => go("run"), title: "Run", body: <p>Scan or type a serial number and press Enter. Each step's reading shows as it runs, and the banner says PASS or FAIL with the reason.</p> },
    { target: ".ts-fault", before: () => go("run"), title: "Try a failing board", body: <p>On the simulated bench, pick a fault here and run again to see how a failure looks.</p> },
    { target: ".ts-opsetup", before: () => go("run"), title: "Operator mode", body: <p>For the production line: a locked full-screen PASS/FAIL. Scan, close the lid, read the result. Only the engineer PIN leaves it.</p> },
    { target: ".ts-filters", before: () => go("history"), title: "History", body: <p>Every run is stored in this browser: yield, why boards fail, the spread of each measurement and Cpk. Export CSVs to share.</p> },
    { target: "[data-tour=tour]", title: "That's it", body: <><p>Replay this tour any time: this <b>Tour</b> button, <b>Replay the tour</b> under the Setup checklist, or press <kbd>?</kbd>.</p><p>Hover a button, or a <b className="tk-tip-mark" style={{ cursor: "default" }}>?</b>, for an explanation.</p></> },
  ];
}
