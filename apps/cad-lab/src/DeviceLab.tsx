import { useEffect, useRef, useState } from "react";
import { DeviceView, readMesh, readStep, type Part } from "./device";

const SAMPLE = `${import.meta.env.BASE_URL}samples/PocketLab.mesh`;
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

  useEffect(() => {
    const v = new DeviceView(host.current!);
    view.current = v;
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
            <b>{parts[focus].name}</b>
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
          <dl className="lab-stats">
            <div><dt>Parts</dt><dd>{parts.length}</dd></div>
            <div><dt>Triangles</dt><dd>{parts.reduce((a, p) => a + (p.geometry.index?.count ?? 0) / 3, 0).toLocaleString()}</dd></div>
            <div><dt>Explodes along</dt><dd>{"xyz"[boom]} axis</dd></div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>View</h3></div>
          <div className="lab-body">
            <div className="seg">
              {(["assembled", "exploded", "section"] as Mode[]).map((m) => (
                <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m}</button>
              ))}
            </div>
            {mode === "exploded" && (
              <>
                <label className="lab-range">Explode <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(+e.target.value)} /></label>
                <div className="seg">
                  {(["x", "y", "z"] as const).map((a, i) => (
                    <button key={a} className={boom === i ? "on" : ""} onClick={() => { setBoom(i as 0 | 1 | 2); view.current?.layout(i as 0 | 1 | 2); }}>along {a}</button>
                  ))}
                </div>
              </>
            )}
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
                    {g.name}{g.ix.length > 1 && <em> ×{g.ix.length}</em>}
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
