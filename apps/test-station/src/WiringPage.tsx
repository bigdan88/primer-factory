import { useMemo, useState } from "react";
import type { FixtureFile, Sequence, Station } from "./model";
import { dividerCal } from "./cal";
import { buildInterface, defaultWiring, dividers, interfaceJson, pinoutCsv, wireListCsv, netlist, kicadNetlist, ROLES, type Role, type Wiring, type Connector, type Pad } from "./wiring";
import { TIP } from "./tips";

function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The interface board: probe roles on the left, the pinout drawing on the right, tables below. */
export function WiringPage({ fx, seq, st, setSt }: { fx: FixtureFile; seq: Sequence; st: Station; setSt: (s: Station) => void }) {
  const wiring = useMemo<Wiring>(() => ({ ...defaultWiring(fx, seq), ...(st.wiring as Wiring | undefined) }), [fx, seq, st.wiring]);
  const board = useMemo(() => buildInterface(fx, wiring, st, seq), [fx, wiring, st, seq]);
  const [hot, setHot] = useState<string | null>(null); // a net under the pointer
  const setRole = (probe: string, role: Role) => setSt({ ...st, wiring: { ...wiring, [probe]: role } });
  const setChan = (probe: string, chan: string) => setSt({ ...st, meter: { ...st.meter, map: { ...st.meter.map, [probe]: chan } } });
  const base = fx.board.replace(/\.[^.]+$/, "");
  const nets = useMemo(() => netlist(board), [board]);
  const divs = useMemo(() => dividers(fx, wiring, st), [fx, wiring, st]);
  const unscaled = divs.filter((d) => { const c = st.meter.cal?.[d.probe]; return !c || Math.abs(c.gain / ((d.rt + d.rb) / d.rb) - 1) >= 0.1; });
  const scaleDividers = () => setSt({ ...st, meter: { ...st.meter, cal: { ...st.meter.cal, ...Object.fromEntries(unscaled.map((d) => [d.probe, dividerCal(d.rt, d.rb, d.label)])) } } });

  return (
    <div className="ts-wiring-page">
      <div className="ts-wire-top">
        <section className="panel">
          <div className="panel-head"><h3>Probe roles</h3><button className="lab-clear" onClick={() => setSt({ ...st, wiring: undefined })} data-tip={TIP.guessRoles}>guess again</button></div>
          <div className="lab-body">
            <table className="ts-wiring">
              <thead><tr><th>Pad</th><th>Probe</th><th>Net</th><th>Role</th><th>Meter</th></tr></thead>
              <tbody>
                {fx.probes.map((p) => {
                  const r = wiring[p.name];
                  const isRelay = r?.startsWith("relay");
                  return (
                    <tr key={p.name} className={hot === p.net ? "hot" : ""} onPointerEnter={() => setHot(p.net)} onPointerLeave={() => setHot(null)}>
                      <td className="mono dim">P{p.channel}</td>
                      <td><b>{p.name}</b></td>
                      <td className="mono">{p.net}</td>
                      <td>
                        <select value={isRelay ? "relay" : r} onChange={(e) => setRole(p.name, (e.target.value === "relay" ? "relay0" : e.target.value) as Role)}>
                          {ROLES.map((o) => <option key={o.role} value={o.role}>{o.label}</option>)}
                        </select>
                        {isRelay && <> # <input className="ts-num" style={{ width: 44 }} type="number" min={0} value={r.slice(5)} onChange={(e) => setRole(p.name, `relay${Math.max(0, parseInt(e.target.value, 10) || 0)}` as Role)} /></>}
                      </td>
                      <td>{r === "ground" || r === "unused" ? <span className="dim">—</span> : <input className="ts-num" style={{ width: 56 }} value={st.meter.map[p.name] ?? ""} onChange={(e) => setChan(p.name, e.target.value)} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="ts-note">Every probe that isn't ground or unused is also measured on its meter channel, so power probes get checked too. The meter column is the same as the Bench page's probe wiring.</p>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h3>Checks</h3></div>
          <div className="lab-body">
            <ul className="ts-checks">{board.checks.map((c, i) => <li key={i} className={c.level}>{c.text}</li>)}</ul>
            {unscaled.length > 0 && <button className="lab-open small" style={{ marginTop: 8 }} onClick={scaleDividers} data-tip={TIP.scaleDividers}>Scale for these dividers ({unscaled.map((d) => d.probe).join(", ")})</button>}
            {divs.length > 0 && unscaled.length === 0 && <p className="ts-note">Divider channels are scaled. Calibrate them on the Bench page against a reference meter.</p>}
          </div>
          <div className="panel-head"><h3>Export</h3></div>
          <div className="lab-body ts-exports">
            <button className="lab-open small" onClick={() => download(`${base}-interface-pinout.csv`, pinoutCsv(board), "text/csv")}>Pinout CSV</button>
            <button className="lab-open small" onClick={() => download(`${base}-wire-list.csv`, wireListCsv(board), "text/csv")}>Wire list CSV</button>
            <button className="lab-open small" onClick={() => download(`${base}-interface.json`, interfaceJson(board, fx), "application/json")} data-tip={TIP.interfaceJson}>Interface JSON (nets)</button>
            <button className="lab-open small" onClick={() => download(`${base}-interface.net`, kicadNetlist(board, fx), "text/plain")} data-tip={TIP.kicad}>KiCad netlist (.net)</button>
            <button className="lab-open small" onClick={() => window.print()}>Print</button>
            <p className="ts-note">KiCad: in the PCB editor, <b>File → Import → Netlist…</b> brings in a pad per probe and J1–J5 with their nets and standard-library footprints, ready to place and route. The JSON has the same nets for other tools.</p>
          </div>
        </section>
      </div>

      <section className="panel ts-print">
        <div className="panel-head"><h3>Interface board pinout · {fx.board}</h3></div>
        <div className="lab-body"><Pinout pads={board.pads} connectors={board.connectors} hot={hot} setHot={setHot} /></div>
      </section>

      <div className="ts-conn-grid ts-print">
        {board.connectors.map((c) => (
          <section key={c.ref} className="panel">
            <div className="panel-head"><h3>{c.ref} · {c.name}</h3><span className="dim ts-part">{c.part}</span></div>
            <div className="lab-body">
              <table className="ts-wiring">
                <thead><tr><th>Pin</th><th>Signal</th><th>Net</th><th>Goes to</th></tr></thead>
                <tbody>{c.pins.filter((p) => p.kind !== "nc" || c.ref !== "J1").map((p) => (
                  <tr key={p.n} className={`${p.kind} ${hot && hot === p.net ? "hot" : ""}`} onPointerEnter={() => p.net && setHot(p.net)} onPointerLeave={() => setHot(null)}>
                    <td className="mono">{p.n}</td><td>{p.signal}</td><td className="mono">{p.net || "—"}</td><td className="dim">{p.to}</td>
                  </tr>
                ))}</tbody>
              </table>
              {c.ref === "J1" && c.pins.some((p) => p.kind === "nc") && <p className="ts-note">Unused J1 pins are left open.</p>}
              {c.note && <p className="ts-note">{c.note}</p>}
            </div>
          </section>
        ))}
      </div>

      <div className="ts-conn-grid ts-print">
        <section className="panel">
          <div className="panel-head"><h3>Wire list · inside the fixture</h3></div>
          <div className="lab-body">
            <table className="ts-wiring">
              <thead><tr><th>From</th><th>To</th><th>Net</th><th>Wire</th></tr></thead>
              <tbody>{board.wires.map((w, i) => <tr key={i}><td>{w.from}</td><td>{w.to}</td><td className="mono">{w.net}</td><td><i className="ts-swatch" style={{ background: w.color }} />{w.gauge} {w.color}</td></tr>)}</tbody>
            </table>
            <p className="ts-note">Solder or wire-wrap to the receptacle tails. Keep power and ground wires short and twisted together.</p>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h3>Nets</h3></div>
          <div className="lab-body">
            <table className="ts-wiring">
              <thead><tr><th>Net</th><th>Connects</th></tr></thead>
              <tbody>{[...nets].map(([n, nodes]) => <tr key={n} className={hot === n ? "hot" : ""} onPointerEnter={() => setHot(n)} onPointerLeave={() => setHot(null)}><td className="mono"><b>{n}</b></td><td className="mono dim">{nodes.join(", ")}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ---------- the drawing ---------- */

const ROW = 17;
const KIND_LABEL: Record<string, string> = { power: "power", ground: "ground", measure: "measure", uart: "UART", relay: "relay / switch", nc: "not connected" };

/** Probe pads on the left, J1 in the middle, the other connectors stacked on the right. */
function Pinout({ pads, connectors, hot, setHot }: { pads: Pad[]; connectors: Connector[]; hot: string | null; setHot: (n: string | null) => void }) {
  const j1 = connectors.find((c) => c.ref === "J1")!;
  const rest = connectors.filter((c) => c.ref !== "J1");
  const padsH = 44 + pads.length * ROW;
  const j1H = 44 + (j1.pins.length / 2) * ROW;
  const restHs = rest.map((c) => 44 + c.pins.length * ROW);
  const restH = restHs.reduce((a, b) => a + b + 14, -14);
  const H = Math.max(padsH, j1H, restH) + 46;
  const W = 1140;
  const cls = (net: string, kind: string) => `ts-pin ${kind} ${hot && net && hot === net ? "hot" : ""}`;
  const enter = (net: string) => () => net && setHot(net);

  let y = 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ts-pinout" onPointerLeave={() => setHot(null)}>
      {/* pads */}
      <g transform="translate(0 0)">
        <rect className="ts-blk" width={300} height={padsH} rx={8} />
        <text className="ts-blk-t" x={14} y={22}>Probe pads</text>
        <text className="ts-blk-s" x={14} y={36}>a wire from each receptacle</text>
        {pads.map((p, i) => (
          <g key={p.name} transform={`translate(0 ${48 + i * ROW})`} className={cls(p.net, p.role.startsWith("power") ? "power" : p.role === "ground" ? "ground" : p.role.startsWith("uart") ? "uart" : p.role.startsWith("relay") ? "relay" : "measure")} onPointerEnter={enter(p.net)}>
            <circle cx={286} cy={0} r={5} />
            <text x={14} y={4} className="n">{p.name}</text>
            <text x={52} y={4}>{p.probe}</text>
            <text x={274} y={4} textAnchor="end" className="net">{p.net}</text>
          </g>
        ))}
      </g>

      {/* J1: two rows, odd pins left, even pins right */}
      <g transform="translate(340 0)">
        <rect className="ts-blk" width={420} height={j1H} rx={8} />
        <text className="ts-blk-t" x={14} y={22}>{j1.ref} · {j1.name}</text>
        <text className="ts-blk-s" x={14} y={36}>{j1.part}</text>
        <rect className="ts-hdr" x={190} y={40} width={40} height={(j1.pins.length / 2) * ROW + 4} rx={3} />
        {Array.from({ length: j1.pins.length / 2 }, (_, k) => {
          const a = j1.pins[2 * k], b = j1.pins[2 * k + 1];
          return (
            <g key={k} transform={`translate(0 ${48 + k * ROW})`}>
              <g className={cls(a.net, a.kind)} onPointerEnter={enter(a.net)}>
                <rect x={196} y={-5} width={10} height={10} rx={1.5} />
                <text x={184} y={4} textAnchor="end">{a.signal}</text>
                <text x={14} y={4} className="net">{a.net}</text>
                <text x={201} y={-7} className="pn" textAnchor="middle">{a.n === 1 ? "1" : ""}</text>
              </g>
              <g className={cls(b.net, b.kind)} onPointerEnter={enter(b.net)}>
                <circle cx={219} cy={0} r={5} />
                <text x={236} y={4}>{b.signal}</text>
                <text x={406} y={4} textAnchor="end" className="net">{b.net}</text>
              </g>
            </g>
          );
        })}
      </g>

      {/* the others */}
      <g transform="translate(800 0)">
        {rest.map((c, ci) => {
          const top = y; y += restHs[ci] + 14;
          return (
            <g key={c.ref} transform={`translate(0 ${top})`}>
              <rect className="ts-blk" width={340} height={restHs[ci]} rx={8} />
              <text className="ts-blk-t" x={14} y={22}>{c.ref} · {c.name}</text>
              <text className="ts-blk-s" x={14} y={36}>{c.part}</text>
              {c.pins.map((p, i) => (
                <g key={p.n} transform={`translate(0 ${48 + i * ROW})`} className={cls(p.net, p.kind)} onPointerEnter={enter(p.net)}>
                  {i === 0 ? <rect x={14} y={-5} width={10} height={10} rx={1.5} /> : <circle cx={19} cy={0} r={5} />}
                  <text x={32} y={4} className="n">{p.n}</text>
                  <text x={50} y={4}>{p.signal.length > 24 ? p.signal.slice(0, 23) + "…" : p.signal}</text>
                  <text x={326} y={4} textAnchor="end" className="net">{p.net || "—"}</text>
                </g>
              ))}
            </g>
          );
        })}
      </g>

      {/* legend */}
      <g transform={`translate(0 ${H - 22})`}>
        {Object.entries(KIND_LABEL).map(([k, label], i) => (
          <g key={k} transform={`translate(${i * 150} 0)`} className={`ts-pin ${k}`}>
            <circle cx={6} cy={0} r={5} /><text x={18} y={4}>{label}</text>
          </g>
        ))}
        <text x={W} y={4} textAnchor="end" className="ts-blk-s">square = pin 1 · hover a net to follow it</text>
      </g>
    </svg>
  );
}
