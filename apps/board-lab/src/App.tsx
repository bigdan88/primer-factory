import { useEffect, useMemo, useRef, useState } from "react";
import { readPcbDoc, type Pcb } from "./altium";
import { BoardView } from "./viewer";
import { tourFor, resolveStop } from "./tour";
import { readSchDoc, projectSheets, hierarchy, type Sheet, type Pt } from "./schematic";
import { SchematicView } from "./SchematicView";

const SAMPLE = `${import.meta.env.BASE_URL}samples/ElkPi.PcbDoc`;
const SAMPLE_SCH = `${import.meta.env.BASE_URL}samples/sch/`;
/** Hosts that only serve common file types (Claude artifacts) get the samples packed as base64 JSON
 *  (`npm run build:artifact`); the project file, an INI, becomes .txt. */
const PACKED = import.meta.env.VITE_PACKED_SAMPLES === "1";
const sampleBytes = (url: string) => PACKED
  ? fetch(url + ".json").then((r) => { if (!r.ok) throw new Error(`Sample not found (${r.status})`); return r.json(); })
      .then((b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
  : fetch(url).then((r) => { if (!r.ok) throw new Error(`Sample not found (${r.status})`); return r.arrayBuffer(); })
      .then((b) => new Uint8Array(b));
type Mode = "assembled" | "exploded" | "section";
export type Layout = "board" | "both" | "schematic";

/** Nets worth a one-click chip: power rails and ground, by name. */
const isRail = (n: string) => /^(\+?\d+V\d*\w*|\d+V\d+\w*|V(CC|DD|IN|BAT|BUS|SYS)\w*|\w*GND\w*|3V3\w*|1V8\w*|5V\w*)$/i.test(n);

export function BoardLab({ dark, layout }: { dark: boolean; layout: Layout }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<BoardView | null>(null);
  const [pcb, setPcb] = useState<Pcb | null>(null);
  const [status, setStatus] = useState<{ msg: string; f: number } | null>({ msg: "Opening the sample board", f: 0 });
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("assembled");
  const [explode, setExplode] = useState(0.6);
  const [cut, setCut] = useState(0.5);
  const [net, setNet] = useState<number | null>(null);
  const [comp, setComp] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState({ top: true, bottom: true, copper: true, mask: true });
  const [stop, setStop] = useState<number | null>(null);
  const [trace, setTrace] = useState(true);
  const [hidden, setHidden] = useState<string[]>([]);
  const [find, setFind] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheetIx, setSheetIx] = useState(0);
  /** the user picked a sheet: light all of its parts on the board */
  const [sheetLit, setSheetLit] = useState(false);
  const [schFocus, setSchFocus] = useState<{ boxes: [Pt, Pt][]; key: string } | null>(null);
  const tour = useMemo(() => tourFor(pcb), [pcb]);
  const stopRef = useRef(stop); stopRef.current = stop;
  // beside the schematic the board reads best straight from above, like the drawing
  const topDown = layout === "both";
  const reset = useRef(() => {});
  reset.current = () => { const v = view.current; if (!v) return; if (topDown) v.top(); else v.home(); };

  useEffect(() => {
    const v = new BoardView(host.current!);
    view.current = v;
    v.onPin = (c) => { setComp(c); v.frame([c]); };
    if (import.meta.env.DEV) (window as unknown as { boardView: BoardView }).boardView = v;
    let down: [number, number] | null = null;
    const el = v.renderer.domElement;
    const pd = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const pu = (e: PointerEvent) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4) { setSheetLit(false); setEcho([]); setComp(v.pick(e.clientX, e.clientY)); }
      down = null;
    };
    el.addEventListener("pointerdown", pd); el.addEventListener("pointerup", pu);
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea")) return;
      if (e.key === "q" || e.key === "Q") v.turn(-1);
      if (e.key === "e" || e.key === "E") v.turn(1);
      if (e.key === "0") reset.current();
      if (stopRef.current != null) {
        if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); document.querySelector<HTMLButtonElement>(".tour-next")?.click(); }
        if (e.key === "ArrowLeft") document.querySelector<HTMLButtonElement>(".tour-prev")?.click();
        if (e.key === "Escape") setStop(null);
      }
    };
    window.addEventListener("keydown", key);
    sampleBytes(SAMPLE)
      .then((b) => open(b, "ElkPi.PcbDoc"))
      .catch((e) => { setError(String(e.message ?? e)); setStatus(null); });
    // the sample's schematic: the project file lists the sheets
    fetch(SAMPLE_SCH + "ElkPi.PrjPcb" + (PACKED ? ".txt" : "")).then((r) => (r.ok ? r.text() : Promise.reject(new Error("no project"))))
      .then((prj) => Promise.all(projectSheets(prj).map((f) => sampleBytes(SAMPLE_SCH + encodeURIComponent(f))
        .then((b) => readSchDoc(b, f)))))
      .then((list) => { setSheets(hierarchy(list)); setSheetIx(0); })
      .catch(() => setSheets([]));
    return () => { window.removeEventListener("keydown", key); v.dispose(); };
  }, []);

  /** Files from the picker or a drop: a .PcbDoc, any number of .SchDoc sheets, or both. */
  async function openFiles(files: File[]) {
    const sch = files.filter((f) => /\.schdoc$/i.test(f.name));
    const pcbFile = files.find((f) => /\.pcbdoc$/i.test(f.name));
    if (sch.length) {
      try {
        const list = await Promise.all(sch.map(async (f) => readSchDoc(new Uint8Array(await f.arrayBuffer()), f.name)));
        setSheets(hierarchy(list)); setSheetIx(0);
      } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    }
    if (pcbFile) {
      if (!sch.length) setSheets([]);
      await open(new Uint8Array(await pcbFile.arrayBuffer()), pcbFile.name);
    }
    if (!sch.length && !pcbFile) setError("Drop an Altium .PcbDoc and/or its .SchDoc sheets.");
  }

  async function open(bytes: Uint8Array, name: string) {
    setError(null); setNet(null); setComp(null); setStop(null); setHidden([]); setFind("");
    try {
      setStatus({ msg: `Reading ${name}`, f: 0.02 });
      await new Promise((r) => setTimeout(r, 0));
      const p = readPcbDoc(bytes, name);
      setPcb(p);
      await view.current!.load(p, (msg, f) => setStatus({ msg, f }));
      reset.current();
      setStatus(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e)); setStatus(null);
    }
  }

  // a tour stop sets the view, lights its block and moves the camera to it
  const spot = useMemo(() => (pcb && tour && stop != null ? resolveStop(pcb, tour[stop]) : null), [pcb, tour, stop]);
  // designator → board parts; a sheet used once per channel repeats its designators on the board
  const desig = useMemo(() => {
    const m = new Map<string, number[]>();
    pcb?.components.forEach((c, i) => m.set(c.designator, [...(m.get(c.designator) ?? []), i]));
    return m;
  }, [pcb]);
  /** every board copy of the part picked on the schematic (one per channel) */
  const [echo, setEcho] = useState<number[]>([]);
  // the sheet the user picked → all its parts light up on the board
  const sheetComps = useMemo(() => (sheetLit && sheets[sheetIx] ? [...new Set(sheets[sheetIx].parts.flatMap((p) => desig.get(p.designator) ?? []))] : []), [sheetLit, sheets, sheetIx, desig]);
  useEffect(() => { if (pcb && showBoard) reset.current(); }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps
  const wasTouring = useRef(false);
  useEffect(() => {
    const v = view.current; if (!v || !pcb) return;
    if (stop == null || !tour) {
      if (wasTouring.current) { setShow((sh) => ({ ...sh, top: true, bottom: true, mask: true })); setMode("assembled"); reset.current(); }
      wasTouring.current = false;
      return;
    }
    wasTouring.current = true;
    const s = tour[stop];
    setNet(null); setComp(null);
    setMode(s.view ?? "assembled");
    if (s.view === "exploded") setExplode(0.8);
    setShow((sh) => ({ ...sh, top: !s.bare, bottom: !s.bare, copper: true, mask: !s.bare }));
    v.frame(spot && spot.comps.length && !s.partsLike ? spot.comps : null, 0.3, !!spot?.below);
  }, [stop, tour, pcb, spot]);

  useEffect(() => {
    // a picked part (no net, no tour) is highlighted on its own
    const pickSpot = !spot && comp != null && net == null ? { comps: echo.length > 1 ? echo : [comp], nets: [] } : null;
    const sheetSpot = !spot && sheetComps.length ? { comps: sheetComps, nets: [] } : null;
    view.current?.set({ spot: spot ?? sheetSpot ?? pickSpot, hidden,
      explode: mode === "exploded" ? explode : mode === "section" ? explode * 0.25 : 0,
      section: mode === "section" ? cut : null,
      netIx: net, show, trace: trace && net != null && stop == null,
    });
  }, [mode, explode, cut, net, show, pcb, spot, trace, comp, hidden, sheetComps, echo]);

  const stats = useMemo(() => {
    if (!pcb) return null;
    const w = pcb.bounds.max[0] - pcb.bounds.min[0], h = pcb.bounds.max[1] - pcb.bounds.min[1];
    const copper = pcb.stack.filter((s) => s.kind === "copper" || s.kind === "plane").length;
    const padCount = new Map<number, number>();
    pcb.pads.forEach((p) => p.net !== 0xffff && padCount.set(p.net, (padCount.get(p.net) ?? 0) + 1));
    return { w, h, copper, padCount };
  }, [pcb]);

  const rails = useMemo(() => pcb ? pcb.nets.map((n, i) => ({ n, i })).filter((x) => isRail(x.n))
    .sort((a, b) => (stats!.padCount.get(b.i) ?? 0) - (stats!.padCount.get(a.i) ?? 0)).slice(0, 10) : [], [pcb, stats]);
  const found = useMemo(() => {
    if (!pcb || query.length < 2) return [];
    const q = query.toLowerCase();
    return pcb.nets.map((n, i) => ({ n, i })).filter((x) => x.n.toLowerCase().includes(q)).slice(0, 12);
  }, [pcb, query]);

  const netInfo = useMemo(() => {
    if (!pcb || net == null) return null;
    const pads = pcb.pads.filter((p) => p.net === net);
    const comps = [...new Set(pads.map((p) => p.comp))].map((c) => pcb.components[c]?.designator).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const tracks = pcb.tracks.filter((t) => t.net === net);
    const length = tracks.reduce((a, t) => a + Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]), 0);
    const layers = [...new Set(tracks.map((t) => t.layer))].map((l) => pcb.layerNames.get(l) ?? `L${l}`);
    // every part the net reaches, with the pins it lands on
    const byComp = new Map<number, typeof pads>();
    pads.forEach((p) => p.comp >= 0 && pcb.components[p.comp] && byComp.set(p.comp, [...(byComp.get(p.comp) ?? []), p]));
    const reach = [...byComp.entries()].map(([ci, ps]) => {
      const c = pcb.components[ci];
      const pins = ps.map((p) => p.name).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const at: [number, number] = [ps.reduce((a, p) => a + p.at[0], 0) / ps.length, ps.reduce((a, p) => a + p.at[1], 0) / ps.length];
      return { ci, c, pins, at };
    }).sort((a, b) => a.c.designator.localeCompare(b.c.designator, undefined, { numeric: true }));
    const layerIds = [...new Set([...tracks.map((t) => t.layer), ...pcb.regions.filter((r) => r.net === net).map((r) => r.layer)])];
    return { pads: pads.length, comps, length, layers, layerIds, reach, vias: pcb.vias.filter((v) => v.net === net).length };
  }, [pcb, net]);

  // trace view: tag every part the net reaches and frame them
  const tracing = trace && net != null && stop == null;
  useEffect(() => {
    const v = view.current; if (!v) return;
    if (!tracing || !netInfo) { v.setPins([]); return; }
    const pinText = (p: string[]) => (p.length > 3 ? `${p.slice(0, 3).join(", ")} +${p.length - 3}` : p.join(", "));
    // a big net (ground, a main rail) would bury the board in tags: tag only the chips and connectors
    const passive = /^(R|C|L|FB|TP|FID|D)\d/i;
    const tagged = netInfo.reach.length > 40 ? netInfo.reach.filter((r) => !passive.test(r.c.designator)) : netInfo.reach;
    v.setPins(tagged.map((r) => ({ comp: r.ci, title: r.c.designator, detail: `pin ${pinText(r.pins)}`, at: r.at, bottom: r.c.bottom })));
  }, [tracing, netInfo]);
  useEffect(() => {
    if (tracing && netInfo) view.current?.frame(netInfo.reach.map((r) => r.ci));
  }, [tracing, net]); // eslint-disable-line react-hooks/exhaustive-deps

  // part search: designator first ("U2" finds U2, U20…), then descriptions and footprints
  const parts = useMemo(() => {
    if (!pcb || find.trim().length < 1) return [];
    const q = find.trim().toLowerCase();
    const score = (c: Pcb["components"][number]) => {
      const d = c.designator.toLowerCase();
      if (d === q) return 0;
      if (d.startsWith(q)) return 1;
      if (q.length >= 2 && (c.comment.toLowerCase().includes(q) || c.pattern.toLowerCase().includes(q))) return 2;
      return -1;
    };
    return pcb.components.map((c) => ({ c, s: score(c) })).filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s || a.c.designator.localeCompare(b.c.designator, undefined, { numeric: true }))
      .slice(0, 40).map((x) => x.c);
  }, [pcb, find]);
  const goTo = (i: number) => { setNet(null); setStop(null); setSheetLit(false); setEcho([]); setComp(i); view.current?.frame([i]); };

  const compInfo = useMemo(() => {
    if (!pcb || comp == null) return null;
    const c = pcb.components[comp];
    const nets = [...new Set(pcb.pads.filter((p) => p.comp === comp && p.net !== 0xffff).map((p) => p.net))];
    return { c, nets };
  }, [pcb, comp]);

  // ---- cross-probing between the board and the schematic, by designator and net name ----
  const where = useMemo(() => {
    const m = new Map<string, number[]>();
    sheets.forEach((s, i) => s.parts.forEach((p) => { const l = m.get(p.designator) ?? []; if (!l.includes(i)) l.push(i); m.set(p.designator, l); }));
    return m;
  }, [sheets]);
  const boxesOn = (ix: number, ds: Set<string>) => sheets[ix]?.parts.filter((p) => ds.has(p.designator)).map((p) => p.box) ?? [];
  const sheetIxRef = useRef(sheetIx); sheetIxRef.current = sheetIx;

  // a part picked anywhere (board, search, a list) → its sheet, zoomed to it
  useEffect(() => {
    if (!pcb || comp == null || !sheets.length) return;
    const d = pcb.components[comp]?.designator; if (!d) return;
    const on = where.get(d); if (!on) return;
    const ix = on.includes(sheetIxRef.current) ? sheetIxRef.current : on[0];
    setSheetIx(ix);
    setSchFocus({ boxes: boxesOn(ix, new Set([d])), key: `p:${d}:${ix}:${Date.now()}` });
  }, [comp, pcb, sheets]); // eslint-disable-line react-hooks/exhaustive-deps

  // a tour stop (a block of the board) → the sheet that holds most of its parts, framed on them
  const stopDesigs = useMemo(() => new Set(spot?.comps.map((c) => pcb?.components[c]?.designator).filter((d): d is string => !!d) ?? []), [spot, pcb]);
  useEffect(() => {
    if (!sheets.length || stop == null) return;
    if (!stopDesigs.size) { setSheetIx(0); setSchFocus(null); return; }   // an overview stop: the top sheet
    const count = sheets.map((s) => s.parts.filter((p) => stopDesigs.has(p.designator)).length);
    const best = count.indexOf(Math.max(...count));
    if (count[best] === 0) return;
    setSheetIx(best);
    setSchFocus({ boxes: boxesOn(best, stopDesigs), key: `t:${stop}` });
  }, [stopDesigs, sheets, stop]); // eslint-disable-line react-hooks/exhaustive-deps

  // a net picked on the board → a sheet where it's labelled, if this one doesn't show it
  const netName = pcb && net != null ? pcb.nets[net] : null;
  useEffect(() => {
    if (!netName || !sheets.length || comp != null) return;
    if (sheets[sheetIxRef.current]?.nets.some((n) => n.name === netName)) return;
    const ix = sheets.findIndex((s) => s.nets.some((n) => n.name === netName));
    if (ix >= 0) { setSheetIx(ix); setSchFocus(null); }
  }, [netName, sheets]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (sheetComps.length) view.current?.frame(sheetComps, 0.3); }, [sheetComps]);

  const pickSheet = (i: number) => { setSheetIx(i); setSheetLit(true); setComp(null); setNet(null); setStop(null); setSchFocus(null); };
  const pickPart = (d: string) => {
    const all = desig.get(d) ?? [];
    setNet(null); setStop(null); setSheetLit(false); setEcho(all);
    if (!all.length) { setComp(null); return; }
    setComp(all[0]); view.current?.frame(all, 0, all.filter((c) => pcb?.components[c]?.bottom).length > all.length / 2);
  };
  const pickNet = (name: string) => {
    const i = pcb?.nets.indexOf(name) ?? -1;
    setStop(null); setSheetLit(false); setComp(null);
    setNet(i >= 0 ? i : null);
  };
  const picked = useMemo(() => new Set(comp != null && pcb ? [pcb.components[comp]?.designator] : []), [comp, pcb]);
  const group = useMemo(() => {
    if (stopDesigs.size) return stopDesigs;
    if (netInfo) return new Set(netInfo.reach.map((r) => r.c.designator));
    return new Set<string>();
  }, [stopDesigs, netInfo]);
  const showSch = layout !== "board" && sheets.length > 0;
  const showBoard = layout !== "schematic" || sheets.length === 0;

  return (
    <div className={`lab-body-grid mode-${mode}${showSch ? (showBoard ? " with-sch" : " sch-only") : ""}`} data-dark={dark} onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
      e.preventDefault();
      openFiles([...e.dataTransfer.files]);
    }}>

      <main className="lab-stage">
        <div ref={host} className="lab-canvas" />
        <div className="lab-tools">
          <button onClick={() => view.current?.turn(-1)} title="Rotate left 45° (Q)">⟲</button>
          <button onClick={() => reset.current()} title="Reset view (0)">⌂</button>
          <button onClick={() => view.current?.top()} title="Top view">▢</button>
          <button onClick={() => view.current?.turn(1)} title="Rotate right 45° (E)">⟳</button>
        </div>
        {status && (
          <div className="lab-status">
            <span>{status.msg}</span>
            <i style={{ width: `${Math.round(status.f * 100)}%` }} />
          </div>
        )}
        {error && <div className="lab-error">{error}</div>}
        {tour && stop != null && (
          <div className="tour-card" key={stop}>
            <div className="tour-head">
              <span>Tour · {stop + 1} / {tour.length}{spot?.below && <em className="tour-below"> · seen from below</em>}</span>
              <button className="tour-x" onClick={() => setStop(null)} title="End the tour (Esc)">×</button>
            </div>
            <h4>{tour[stop].title}</h4>
            <p>{tour[stop].body}</p>
            {tour[stop].teach && <p className="tour-teach"><b>Takeaway</b>{tour[stop].teach}</p>}
            {tour[stop].nets && (
              <div className="tour-legend">
                {tour[stop].nets!.map(([n, col]) => <span key={n}><i style={{ background: col }} />{n}</span>)}
              </div>
            )}
            <div className="tour-nav">
              <button className="tour-prev" disabled={stop === 0} onClick={() => setStop(stop - 1)}>← Back</button>
              <div className="tour-dots">{tour.map((_, i) => <i key={i} className={i === stop ? "on" : ""} onClick={() => setStop(i)} />)}</div>
              <button className="tour-next" onClick={() => setStop(stop + 1 < tour.length ? stop + 1 : null)}>{stop + 1 < tour.length ? "Next →" : "Finish"}</button>
            </div>
          </div>
        )}
        {compInfo && (
          <div className="lab-pop">
            <b>{compInfo.c.designator}</b> <span>{compInfo.c.pattern}</span>
            {compInfo.c.comment && <em>{compInfo.c.comment}</em>}
            <small>{compInfo.c.bottom ? "bottom side" : "top side"} · {compInfo.nets.length} nets{echo.length > 1 && echo.includes(comp!) ? ` · ${echo.length} copies lit, one per channel` : ""}</small>
            <div className="chips">
              {compInfo.nets.slice(0, 14).map((n) => (
                <button key={n} className={net === n ? "on" : ""} onClick={() => setNet(net === n ? null : n)}>{pcb!.nets[n]}</button>
              ))}
            </div>
          </div>
        )}
      </main>

      {showSch && (
        <section className="lab-sch">
          <SchematicView sheets={sheets} ix={Math.min(sheetIx, sheets.length - 1)} onSheet={pickSheet} focus={schFocus}
            picked={picked} group={group} net={netName} onPart={pickPart} onNet={pickNet} />
          {sheetLit && sheetComps.length > 0 && (
            <div className="sch-note">{sheets[sheetIx].title}: {sheetComps.length} parts lit on the board <button onClick={() => setSheetLit(false)}>×</button></div>
          )}
        </section>
      )}

      <aside className="lab-side">
        <section className="panel">
          <div className="panel-head"><h3>Board</h3>
            <label className="lab-open small">
              <input type="file" multiple accept=".pcbdoc,.PcbDoc,.schdoc,.SchDoc" onChange={(e) => openFiles([...(e.target.files ?? [])])} />
              Open files
            </label>
          </div>
          <div className="lab-file">{pcb?.name ?? "–"}</div>
          {pcb?.name === "ElkPi.PcbDoc" && (
            <p className="lab-credit">Sample: <a href="https://github.com/elk-audio/elk-pi-hardware" target="_blank" rel="noreferrer">Elk Pi hardware</a> by Elk Audio, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Shown unmodified; the tour is our annotation.</p>
          )}
          {tour && showBoard && (
            <button className="lab-play" onClick={() => setStop(stop == null ? 0 : null)}>
              <span>{stop == null ? "▶" : "■"}</span>{stop == null ? `Take the tour · ${tour.length} stops` : "End the tour"}
            </button>
          )}
          {pcb && stats && (
            <dl className="lab-stats">
              <div><dt>Size</dt><dd>{stats.w.toFixed(1)} × {stats.h.toFixed(1)} mm</dd></div>
              <div><dt>Thickness</dt><dd>{pcb.thickness.toFixed(2)} mm · {stats.copper} copper</dd></div>
              <div><dt>Parts</dt><dd>{pcb.components.length} · {pcb.models.size} STEP models</dd></div>
              <div><dt>Nets</dt><dd>{pcb.nets.length}</dd></div>
              <div><dt>Tracks</dt><dd>{pcb.tracks.length.toLocaleString()}</dd></div>
              <div><dt>Vias · pads</dt><dd>{pcb.vias.length.toLocaleString()} · {pcb.pads.length.toLocaleString()}</dd></div>
            </dl>
          )}
        </section>

        <section className="panel">
          <div className="panel-head"><h3>View</h3></div>
          <div className="lab-body">
            <div className="seg">
              {(["assembled", "exploded", "section"] as Mode[]).map((m) => (
                <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m}</button>
              ))}
            </div>
            {mode !== "assembled" && (
              <label className="lab-range">Explode <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(+e.target.value)} /></label>
            )}
            {mode === "section" && (
              <label className="lab-range">Cut at <input type="range" min={0} max={1} step={0.005} value={cut} onChange={(e) => setCut(+e.target.value)} /></label>
            )}
            <div className="lab-toggles">
              {(["top", "bottom", "mask", "copper"] as const).map((k) => (
                <button key={k} className="switch-row" onClick={() => setShow({ ...show, [k]: !show[k] })}>
                  <span>{{ top: "Top parts", bottom: "Bottom parts", mask: "Solder mask + silk", copper: "Copper layers" }[k]}</span>
                  <span className={`switch ${show[k] ? "on" : ""}`}><i /></span>
                </button>
              ))}
            </div>
            {pcb && <div className="lab-stack-head"><span>Layers · click to hide</span>{hidden.length > 0 && <button className="lab-clear" onClick={() => setHidden([])}>show all</button>}</div>}
            {pcb && (
              <ol className="lab-stack">
                {pcb.stack.map((s, i) => ({ s, i, key: view.current?.stackKey(i) })).filter(({ s }) => s.kind !== "paste").map(({ s, i, key }) => {
                  const off = !!key && hidden.includes(key);
                  return (
                    <li key={i} className={`${s.kind}${off ? " off" : ""}${key ? " can" : ""}`} title={key ? (off ? "Show this layer" : "Hide this layer") : undefined}
                      onClick={() => key && setHidden(off ? hidden.filter((h) => h !== key) : [...hidden, key])}>
                      <span>{key && <i className="eye">{off ? "○" : "●"}</i>}{s.name}</span><em>{s.thick > 0 ? `${(s.thick * 1000).toFixed(0)} µm` : ""}</em>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Parts</h3>{find && <button className="lab-clear" onClick={() => { setFind(""); setComp(null); }}>clear</button>}</div>
          <div className="lab-body">
            <input className="lab-search" placeholder="Find a part: U25, LED, regulator…" value={find} onChange={(e) => setFind(e.target.value)} />
            {find.trim() && (
              parts.length ? (
                <ul className="lab-where">
                  {parts.map((c) => (
                    <li key={c.index} className={comp === c.index ? "on" : ""} onClick={() => goTo(c.index)} title={c.comment}>
                      <b>{c.designator}</b><span>{c.comment || c.pattern}</span><em>{c.bottom ? "under" : "top"}</em>
                    </li>
                  ))}
                </ul>
              ) : <p className="lab-hint">No part matches “{find}”.</p>
            )}
          </div>
        </section>

        <section className="panel grow">
          <div className="panel-head"><h3>Nets</h3>{net != null && <button className="lab-clear" onClick={() => setNet(null)}>clear</button>}</div>
          <div className="lab-body">
            <div className="chips">
              {rails.map(({ n, i }) => (
                <button key={i} className={net === i ? "on" : ""} onClick={() => setNet(net === i ? null : i)}>{n}</button>
              ))}
            </div>
            <input className="lab-search" placeholder="Find a net…" value={query} onChange={(e) => setQuery(e.target.value)} />
            {found.length > 0 && (
              <div className="chips">
                {found.map(({ n, i }) => <button key={i} className={net === i ? "on" : ""} onClick={() => setNet(i)}>{n}</button>)}
              </div>
            )}
            {netInfo && pcb && net != null && (
              <div className="lab-net">
                <b>{pcb.nets[net]}</b>
                <p>{netInfo.pads} pads on {netInfo.comps.length} parts · {netInfo.vias} vias · {netInfo.length.toFixed(0)} mm of track{netInfo.layers.length ? ` on ${netInfo.layers.join(", ")}` : ""}</p>
                <button className="switch-row" onClick={() => setTrace(!trace)}><span>Trace view (x-ray, tag every part)</span><span className={`switch ${trace ? "on" : ""}`}><i /></span></button>
                {tracing && view.current && (
                  <div className="lab-legend">
                    {view.current.traceLegend().filter((l) => netInfo.layerIds.includes(l.id) || netInfo.vias > 0).map((l) => (
                      <span key={l.id} style={{ opacity: netInfo.layerIds.includes(l.id) ? 1 : 0.4 }}><i style={{ background: l.color }} />{l.name}</span>
                    ))}
                    {netInfo.vias > 0 && <span><i style={{ background: "#fff", outline: "1px solid var(--ink-3)" }} />via</span>}
                  </div>
                )}
                <b className="lab-where-head">Where it goes · {netInfo.reach.length} parts</b>
                <ul className="lab-where">
                  {netInfo.reach.map((r) => (
                    <li key={r.ci} className={comp === r.ci ? "on" : ""} onClick={() => { setComp(r.ci); view.current?.frame([r.ci]); }} title={r.c.comment}>
                      <b>{r.c.designator}</b><span>{r.c.comment || r.c.pattern}{r.c.bottom ? " · underside" : ""}</span><em>{r.pins.length > 4 ? `${r.pins.length} pins` : `pin ${r.pins.join(", ")}`}</em>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="lab-hint">Click a part to see its nets. Drag to orbit, scroll to zoom, Q/E turn 45°. Drop your own .PcbDoc and its .SchDoc sheets anywhere (select them all at once); they are read in the browser and never uploaded.</p>
          </div>
        </section>
      </aside>
    </div>
  );
}
