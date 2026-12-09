import { useEffect, useRef, useState } from "react";
import { DeviceView, readMesh, readStep, type Part } from "./device";

const SAMPLE = `${import.meta.env.BASE_URL}samples/PocketLab.mesh`;

/**
 * Presenter names for the sample's parts (Pocket Lab Power Supply, CERN-OHL-S).
 * Other files fall back to a tidied version of the CAD name.
 */
const NOTES: Record<string, { title: string; detail: string }> = {
  "Faceplate": { title: "Faceplate", detail: "Front panel with the display window" },
  "EncoderKnob": { title: "Encoder knob", detail: "Sets output voltage and current limit" },
  "21700-battery-pack": { title: "4S Li-ion battery", detail: "Four 21700 cells in series, with BMS" },
  "Case": { title: "Case", detail: "3D-printed body" },
  "90751A112_18-8 Stainless Steel Socket Head Screws": { title: "M3 screws", detail: "Into threaded inserts in the case" },
  "HCMS-297X-Backpack-v1": { title: "Display board", detail: "8-character LED matrix (HCMS-297x)" },
  "Button-cap": { title: "Button cap", detail: "Over the push button" },
  "battery-charger-pcb-v4": { title: "Main board", detail: "USB-C PD charging and the adjustable output" },
  "spacer-plate": { title: "Spacer plate", detail: "Holds the main board above the battery" },
};

/** "battery-charger-pcb-v4" → "Battery charger PCB"; drops vendor part numbers like "90751A112_". */
export function tidy(name: string) {
  const s = name.replace(/^[A-Z0-9]*\d[A-Z0-9]*_/i, "").replace(/[-_]+v?\d+$/i, "").replace(/[-_]+/g, " ").trim();
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/\b(pcb|usb|led|bms)\b/gi, (m) => m.toUpperCase());
}
type Mode = "assembled" | "exploded" | "section";

export function DeviceLab() {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<DeviceView | null>(null);
  const [parts, setParts] = useState<Part[]>([]);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<string | null>("Opening the sample device");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("assembled");
  const [explode, setExplode] = useState(0.7);
  const [axis, setAxis] = useState<0 | 1 | 2>(1);
  const [cut, setCut] = useState(0.5);
  const [focus, setFocus] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [flip, setFlip] = useState(true);
  const [boom, setBoom] = useState<0 | 1 | 2>(2);
  const [labels, setLabels] = useState(true);
  const [playing, setPlaying] = useState<null | "apart" | "together">(null);

  useEffect(() => {
    const v = new DeviceView(host.current!);
    view.current = v;
    v.onPick = (i) => setFocus((f) => (f === i ? null : i));
    let down: [number, number] | null = null;
    const el = v.renderer.domElement;
    const pd = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const pu = (e: PointerEvent) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4) setFocus(v.pick(e.clientX, e.clientY));
      down = null;
    };
    el.addEventListener("pointerdown", pd); el.addEventListener("pointerup", pu);
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea")) return;
      if (e.key === "q" || e.key === "Q") v.turn(-1);
      if (e.key === "e" || e.key === "E") v.turn(1);
      if (e.key === "0") v.home();
      if (e.key === "p" || e.key === "P") document.querySelector<HTMLButtonElement>(".lab-play")?.click();
    };
    window.addEventListener("keydown", key);
    fetch(SAMPLE).then((r) => { if (!r.ok) throw new Error(`Sample not found (${r.status})`); return r.arrayBuffer(); })
      .then((b) => show(readMesh(b), true))
      .catch((e) => { setError(String(e.message ?? e)); setStatus(null); });
    return () => { window.removeEventListener("keydown", key); v.dispose(); };
  }, []);

  function show(r: { source: string; parts: Part[] }, flipped = false) {
    setParts(r.parts); setName(r.source); setFocus(null); setHidden(new Set()); setFlip(flipped);
    view.current!.load(r.parts, flipped);
    setBoom(view.current!.autoAxis());
    setStatus(null);
  }
  function reflip() {
    const f = !flip; setFlip(f);
    view.current!.load(parts, f); view.current!.layout(boom);
  }

  async function open(f: File) {
    setError(null);
    const buf = await f.arrayBuffer();
    try {
      if (/\.mesh$/i.test(f.name)) return show(readMesh(buf));
      setStatus(`Reading ${f.name} (${(f.size / 1e6).toFixed(1)} MB). Large assemblies take a while.`);
      const r = await readStep(buf);
      show({ ...r, source: f.name });
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setStatus(null); }
  }

  useEffect(() => {
    view.current?.set({
      explode: mode === "exploded" ? explode : 0,
      section: mode === "section" ? { axis, at: cut } : null,
      focus, hidden,
    });
  }, [mode, explode, axis, cut, focus, hidden, parts]);

  // labels follow the parts whenever the device is apart
  useEffect(() => {
    const seen = new Map<string, number[]>();
    parts.forEach((p, i) => seen.set(p.name, [...(seen.get(p.name) ?? []), i]));
    const items = [...seen.entries()].map(([n, ix]) => {
      const note = NOTES[n];
      const title = (note?.title ?? tidy(n)) + (ix.length > 1 ? ` ×${ix.length}` : "");
      return { ix, title, detail: note?.detail };
    });
    view.current?.setLabels(items, labels && mode === "exploded");
  }, [parts, labels, mode]);

  function play() {
    const v = view.current;
    if (!v || v.playing) return;
    const apart = mode !== "exploded" || explode < 0.5;
    setPlaying(apart ? "apart" : "together");
    if (apart) { setMode("exploded"); }
    v.play(apart ? 1 : -1, () => {
      setPlaying(null);
      if (apart) setExplode(1); else { setMode("assembled"); setExplode(1); }
    });
  }
  const apart = mode === "exploded" && explode >= 0.5;

  const toggle = (i: number) => { const h = new Set(hidden); h.has(i) ? h.delete(i) : h.add(i); setHidden(h); };
  // group identical parts (four screws) in the list
  const groups = parts.reduce<{ name: string; ix: number[] }[]>((acc, p, i) => {
    const g = acc.find((x) => x.name === p.name);
    g ? g.ix.push(i) : acc.push({ name: p.name, ix: [i] });
    return acc;
  }, []);

  return (
    <div className={`lab-body-grid mode-${mode}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
      e.preventDefault();
      const f = e.dataTransfer.files[0];
      if (f) open(f);
    }}>
      <main className="lab-stage">
        <div ref={host} className="lab-canvas" />
        <div className="lab-tools">
          <button onClick={() => view.current?.turn(-1)} title="Rotate left 45° (Q)">⟲</button>
          <button onClick={() => view.current?.home()} title="Reset view (0)">⌂</button>
          <button onClick={() => view.current?.top()} title="Top view">▢</button>
          <button onClick={() => view.current?.turn(1)} title="Rotate right 45° (E)">⟳</button>
        </div>
        {status && <div className="lab-status"><span>{status}</span><i className="indeterminate" /></div>}
        {error && <div className="lab-error">{error}</div>}
        {focus != null && parts[focus] && (
          <div className="lab-pop">
            <b>{NOTES[parts[focus].name]?.title ?? tidy(parts[focus].name)}</b>
            {NOTES[parts[focus].name] && <em>{NOTES[parts[focus].name].detail}</em>}
            <small>{(parts[focus].geometry.index!.count / 3).toLocaleString()} triangles · click empty space to clear</small>
          </div>
        )}
      </main>

      <aside className="lab-side">
        <section className="panel">
          <div className="panel-head"><h3>Device</h3>
            <label className="lab-open small">
              <input type="file" accept=".step,.stp,.mesh" onChange={(e) => { const f = e.target.files?.[0]; if (f) open(f); }} />
              Open .step
            </label>
          </div>
          <div className="lab-file">{name || "–"}</div>
          {name === "Full-Model.step" && (
            <p className="lab-credit">Sample: the enclosure model of the <a href="https://github.com/BenMakesEverything/Pocket-Lab-Power-Supply" target="_blank" rel="noreferrer">Pocket Lab Power Supply</a> by BenMakesEverything, <a href="https://ohwr.org/cern_ohl_s_v2.txt" target="_blank" rel="noreferrer">CERN-OHL-S-2.0</a>. Converted from STEP to a mesh for the browser; part names and notes are ours.</p>
          )}
          <dl className="lab-stats">
            <div><dt>Parts</dt><dd>{parts.length}</dd></div>
            <div><dt>Triangles</dt><dd>{parts.reduce((a, p) => a + (p.geometry.index?.count ?? 0) / 3, 0).toLocaleString()}</dd></div>
            <div><dt>Explodes along</dt><dd>{"xyz"[boom]} axis</dd></div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>View</h3></div>
          <div className="lab-body">
            <button className="lab-play" onClick={play} disabled={!!playing || parts.length === 0}>
              <span>{playing ? "…" : apart ? "⏮" : "▶"}</span>{playing === "apart" ? "Taking it apart" : playing === "together" ? "Putting it back" : apart ? "Reassemble" : "Take it apart"}<kbd>P</kbd>
            </button>
            <div className="seg">
              {(["assembled", "exploded", "section"] as Mode[]).map((m) => (
                <button key={m} className={mode === m ? "on" : ""} disabled={!!playing} onClick={() => setMode(m)}>{m}</button>
              ))}
            </div>
            {mode === "exploded" && (
              <>
                <label className="lab-range">Explode <input type="range" min={0} max={1} step={0.01} value={explode} disabled={!!playing} onChange={(e) => setExplode(+e.target.value)} /></label>
                <div className="seg">
                  {(["x", "y", "z"] as const).map((a, i) => (
                    <button key={a} className={boom === i ? "on" : ""} onClick={() => { setBoom(i as 0 | 1 | 2); view.current?.layout(i as 0 | 1 | 2); }}>along {a}</button>
                  ))}
                </div>
              </>
            )}
            <button className="switch-row" onClick={() => setLabels(!labels)}><span>Labels (when apart)</span><span className={`switch ${labels ? "on" : ""}`}><i /></span></button>
            <button className="switch-row" onClick={reflip}><span>Turn the model over</span><span className={`switch ${flip ? "on" : ""}`}><i /></span></button>
            {mode === "section" && (
              <>
                <div className="seg">
                  {(["x", "y", "z"] as const).map((a, i) => (
                    <button key={a} className={axis === i ? "on" : ""} onClick={() => setAxis(i as 0 | 1 | 2)}>cut {a}</button>
                  ))}
                </div>
                <label className="lab-range">Cut at <input type="range" min={0} max={1} step={0.005} value={cut} onChange={(e) => setCut(+e.target.value)} /></label>
              </>
            )}
          </div>
        </section>

        <section className="panel grow">
          <div className="panel-head"><h3>Parts</h3>{focus != null && <button className="lab-clear" onClick={() => setFocus(null)}>clear</button>}</div>
          <div className="lab-body">
            <ul className="lab-parts-list">
              {groups.map((g) => (
                <li key={g.name} className={g.ix.includes(focus ?? -1) ? "on" : ""}>
                  <button className="name" onClick={() => setFocus(g.ix.includes(focus ?? -1) ? null : g.ix[0])}>
                    {NOTES[g.name]?.title ?? tidy(g.name)}{g.ix.length > 1 && <em> ×{g.ix.length}</em>}
                  </button>
                  <button className={`switch ${g.ix.every((i) => !hidden.has(i)) ? "on" : ""}`} onClick={() => g.ix.forEach(toggle)} title="Show / hide"><i /></button>
                </li>
              ))}
            </ul>
            <p className="lab-hint">Click a part to highlight it; the rest turn to glass. Drop a .step file anywhere: it is read in your browser with OpenCascade and never uploaded.</p>
          </div>
        </section>
      </aside>
    </div>
  );
}
