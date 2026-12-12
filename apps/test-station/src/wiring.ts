/**
 * The interface board: what sits between the probes and the instruments.
 *
 * Every probe's receptacle is wired to a pad on the board (P<fixture channel>). The board
 * routes each net to the connectors the instruments plug into:
 *
 *   J1 MEASURE  2-row IDC header: pin 2k−1 = channel k HI (the probe), pin 2k = channel k LO (GND)
 *   J2 POWER    terminal block: CH1+ CH1− CH2+ CH2− CH3+ CH3−; every − is board ground
 *   J3 UART     6-pin header in the FTDI TTL-232R order (GND CTS VCC TXD RXD RTS); VCC left open
 *   J4 RELAYS   COM/NO pairs: closing relay n shorts its probe to ground (a button press, a jumper)
 *   J5 LID      the lid switch, to the relay board's GPIO input and ground
 *
 * A probe has one role (measure, power, ground, UART, relay, unused). Every probe that isn't
 * ground or unused is also measured if it has a meter channel, so power probes are checked too.
 */
import type { FixtureFile, Sequence, Station } from "./model";
import { isGround, nominal } from "./model";

export type Role = "measure" | "power1" | "power2" | "power3" | "ground" | "uart-tx" | "uart-rx" | `relay${number}` | "unused";
export type Wiring = Record<string, Role>;

export const ROLES: { role: Role | "relay"; label: string }[] = [
  { role: "measure", label: "Measure" },
  { role: "power1", label: "Power CH1 +" },
  { role: "power2", label: "Power CH2 +" },
  { role: "power3", label: "Power CH3 +" },
  { role: "ground", label: "Ground" },
  { role: "uart-tx", label: "UART: board TX" },
  { role: "uart-rx", label: "UART: board RX" },
  { role: "relay", label: "Relay to GND" },
  { role: "unused", label: "Not wired" },
];

const UART_TX = /(^|[_\W])(U?TXD?|TX_OUT)\d*$/i;
const UART_RX = /(^|[_\W])(U?RXD?|RX_IN)\d*$/i;

/** First guess: GND nets are ground, UART-looking nets are UART, the probe on the net the
 *  sequence powers (its first supply-on voltage) gets that channel, the rest are measured. */
export function defaultWiring(fx: FixtureFile, seq?: Sequence): Wiring {
  const w: Wiring = {};
  const on = seq?.steps.find((s) => s.kind === "psu" && s.on);
  let powered = false;
  for (const p of fx.probes) {
    if (isGround(p.net)) w[p.name] = "ground";
    else if (UART_TX.test(p.net)) w[p.name] = "uart-tx";
    else if (UART_RX.test(p.net)) w[p.name] = "uart-rx";
    else if (on && !powered && nominal(p.net) === on.volts) { w[p.name] = `power${on.ch ?? 1}` as Role; powered = true; }
    else w[p.name] = "measure";
  }
  return w;
}

export interface Pin { n: number; signal: string; net: string; to: string; kind: "power" | "ground" | "measure" | "uart" | "relay" | "nc" }
export interface Connector { ref: string; name: string; part: string; rows: 1 | 2; pins: Pin[]; note?: string }
export interface Pad { name: string; probe: string; net: string; role: Role }
export interface Wire { from: string; to: string; net: string; gauge: string; color: string }
export interface Check { level: "error" | "warn" | "ok"; text: string }
export interface InterfaceBoard { pads: Pad[]; connectors: Connector[]; wires: Wire[]; checks: Check[] }

const WIRE: Record<string, [string, string]> = {
  power: ["22 AWG", "red"], ground: ["22 AWG", "black"], measure: ["26 AWG", "blue"],
  uart: ["26 AWG", "orange"], relay: ["26 AWG", "green"],
};
const kindOf = (r: Role): Pin["kind"] => (r.startsWith("power") ? "power" : r === "ground" ? "ground" : r.startsWith("uart") ? "uart" : r.startsWith("relay") ? "relay" : "measure");

/** Closest E24 value, in ohms. */
function e24(r: number) {
  const E = [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
  const d = Math.pow(10, Math.floor(Math.log10(r)));
  return d * E.reduce((a, b) => (Math.abs(b - r / d) < Math.abs(a - r / d) ? b : a));
}
const ohms = (r: number) => (r >= 1e6 ? `${+(r / 1e6).toFixed(2)}M` : r >= 1e3 ? `${+(r / 1e3).toFixed(2)}k` : `${r}`);

export function buildInterface(fx: FixtureFile, wiring: Wiring, st: Station, seq?: Sequence): InterfaceBoard {
  const checks: Check[] = [];
  const role = (name: string): Role => wiring[name] ?? (isGround(fx.probes.find((p) => p.name === name)?.net ?? "") ? "ground" : "measure");
  const wired = fx.probes.filter((p) => role(p.name) !== "unused");
  const grounds = wired.filter((p) => role(p.name) === "ground");
  const GND = grounds[0]?.net || "GND";
  // every ground probe joins one board ground, whatever its net is called on the board under test
  const pads: Pad[] = wired.map((p) => ({ name: `P${p.channel}`, probe: p.name, net: role(p.name) === "ground" ? GND : p.net || p.name, role: role(p.name) }));
  const groundNets = [...new Set(grounds.map((p) => p.net))];

  /* J1: measurement */
  const meter = st.meter.link;
  const measured = wired.filter((p) => role(p.name) !== "ground" && st.meter.map[p.name]);
  const byChan = [...measured].sort((a, b) => st.meter.map[a.name].localeCompare(st.meter.map[b.name], undefined, { numeric: true }));
  const slots = Math.max(10, byChan.length);
  const j1pins: Pin[] = [];
  for (let k = 0; k < slots; k++) {
    const p = byChan[k];
    const chan = p ? st.meter.map[p.name] : "";
    const where = meter === "numato" ? `ADC input ${chan}` : meter === "dmm-mux" ? `mux relay ${chan} → DMM` : `DAQ channel ${chan}`;
    j1pins.push(p
      ? { n: 2 * k + 1, signal: `${chan} HI · ${p.name}`, net: p.net, to: `${where} ${meter === "numato" ? "" : "H"}`.trim(), kind: "measure" }
      : { n: 2 * k + 1, signal: "—", net: "", to: "", kind: "nc" });
    j1pins.push(p
      ? { n: 2 * k + 2, signal: `${chan} LO`, net: GND, to: meter === "numato" ? "ADC module GND" : meter === "dmm-mux" ? "DMM LO" : `DAQ channel ${chan} L`, kind: "ground" }
      : { n: 2 * k + 2, signal: "—", net: "", to: "", kind: "nc" });
  }
  const meterName = meter === "numato" ? "Numato ADC module" : meter === "dmm-mux" ? "DMM through the mux relays" : "DAQ multiplexer card (DAQM901A: H/L screw terminals per channel)";
  const connectors: Connector[] = [{
    ref: "J1", name: "Measure", part: `2 × ${slots} IDC header, 2.54 mm`, rows: 2, pins: j1pins,
    note: `Ribbon cable to the ${meterName}. Every LO goes to board ground at one point.`,
  }];

  /* J2: power */
  const j2: Pin[] = [];
  for (const ch of [1, 2, 3]) {
    const ps = wired.filter((p) => role(p.name) === `power${ch}`);
    const chNets = [...new Set(ps.map((p) => p.net))];
    if (chNets.length > 1) checks.push({ level: "error", text: `CH${ch} is wired to probes on different nets (${chNets.join(", ")}): that shorts them together.` });
    const net = chNets[0] ?? "";
    j2.push({ n: 2 * ch - 1, signal: `CH${ch} +`, net: ps.length ? net : "", to: ps.length ? `PSU CH${ch} +` : "", kind: ps.length ? "power" : "nc" });
    j2.push({ n: 2 * ch, signal: `CH${ch} −`, net: ps.length ? GND : "", to: ps.length ? `PSU CH${ch} −` : "", kind: ps.length ? "ground" : "nc" });
  }
  connectors.push({ ref: "J2", name: "Power", part: "6-way 5.08 mm terminal block", rows: 1, pins: j2, note: "Twisted pairs, + with its −, to the supply. The − terminals are joined on the board, so the channels share ground." });

  /* J3: UART, FTDI TTL-232R-3V3 cable order */
  const tx = wired.find((p) => role(p.name) === "uart-tx"), rx = wired.find((p) => role(p.name) === "uart-rx");
  connectors.push({
    ref: "J3", name: "UART", part: "1 × 6 header, 2.54 mm (FTDI TTL-232R order)", rows: 1,
    pins: [
      { n: 1, signal: "GND", net: GND, to: "cable black (GND)", kind: "ground" },
      { n: 2, signal: "CTS", net: "", to: "cable brown, not used", kind: "nc" },
      { n: 3, signal: "VCC", net: "", to: "cable red: leave open, don't power the board from the cable", kind: "nc" },
      { n: 4, signal: "TXD → board RX", net: rx?.net ?? "", to: "cable orange (TXD)", kind: rx ? "uart" : "nc" },
      { n: 5, signal: "RXD ← board TX", net: tx?.net ?? "", to: "cable yellow (RXD)", kind: tx ? "uart" : "nc" },
      { n: 6, signal: "RTS", net: "", to: "cable green, not used", kind: "nc" },
    ],
    note: tx || rx ? "Cross-over is done here: the cable's TXD goes to the board's RX." : "No probe carries the UART: wire the board's own UART connector to J3 pins 4 and 5.",
  });

  /* J4: relays */
  const relayed = wired.filter((p) => role(p.name).startsWith("relay"));
  if (relayed.length) connectors.push({
    ref: "J4", name: "Relays", part: `${relayed.length * 2}-way 5.08 mm terminal block`, rows: 1,
    pins: relayed.flatMap((p, i) => {
      const n = role(p.name).slice(5);
      return [
        { n: 2 * i + 1, signal: `RL${n} COM · ${p.name}`, net: p.net, to: `relay ${n} COM`, kind: "relay" as const },
        { n: 2 * i + 2, signal: `RL${n} NO`, net: GND, to: `relay ${n} NO`, kind: "ground" as const },
      ];
    }),
    note: "Closing the relay shorts the probe to ground. Use a relay step in the sequence to press it.",
  });

  /* J5: lid switch */
  connectors.push({
    ref: "J5", name: "Lid switch", part: "2-way header", rows: 1,
    pins: [
      { n: 1, signal: "LID", net: "LID_SW", to: `relay board GPIO ${st.relay.interlock}`, kind: "relay" },
      { n: 2, signal: "GND", net: "RELAY_GND", to: "relay board GND", kind: "ground" },
    ],
    note: "Normally open, closed with the lid down: the input reads 1. Keep it apart from the board's ground. With AC mains, this switch also breaks the contactor coil, in hardware.",
  });

  /* wires inside the fixture: receptacle → pad */
  const wires: Wire[] = pads.map((p) => {
    const [gauge, color] = WIRE[kindOf(p.role)];
    return { from: `${p.probe} receptacle (fixture ch ${p.name.slice(1)})`, to: `${p.name} on the interface board`, net: p.net, gauge, color };
  });

  /* checks */
  const chans = measured.map((p) => st.meter.map[p.name]);
  const dup = chans.filter((c, i) => chans.indexOf(c) !== i);
  if (dup.length) checks.push({ level: "error", text: `Meter channel ${[...new Set(dup)].join(", ")} is used by more than one probe.` });
  const unmeasured = wired.filter((p) => role(p.name) !== "ground" && !st.meter.map[p.name]);
  if (unmeasured.length) checks.push({ level: "warn", text: `${unmeasured.map((p) => p.name).join(", ")} ${unmeasured.length === 1 ? "has" : "have"} no meter channel, so the station can't measure ${unmeasured.length === 1 ? "it" : "them"}.` });
  if (groundNets.length > 1) checks.push({ level: "warn", text: `Ground probes on ${groundNets.join(", ")} are joined on the interface board as ${GND}. Fine if the board joins them anyway; not if they're meant to stay apart.` });
  if (!grounds.length) checks.push({ level: "error", text: "No probe is ground. The supply return and the meter's LO need at least one." });
  const powerProbes = wired.filter((p) => role(p.name).startsWith("power"));
  if (grounds.length === 1 && powerProbes.length) checks.push({ level: "warn", text: `Only one ground probe (${grounds[0].name}). It carries the supply's return current and is also the meter's reference, so its contact resistance shows up in every reading. Add a second ground probe (a ground pad or a plated mounting hole) and use one for power, one for sense.` });
  for (const s of seq?.steps ?? []) {
    if (s.kind === "psu" && s.on) {
      const ps = wired.filter((p) => role(p.name) === `power${s.ch ?? 1}`);
      if (!ps.length) checks.push({ level: "error", text: `The sequence turns on CH${s.ch ?? 1} (${s.volts} V), but no probe is wired to it. Set a probe's role to Power CH${s.ch ?? 1}.` });
      else if ((s.amps ?? 0) / ps.length > 1.5) checks.push({ level: "warn", text: `CH${s.ch ?? 1} can deliver ${s.amps} A through ${ps.length} probe${ps.length === 1 ? "" : "s"}. Check your probes' current rating, or share the current over more probes.` });
    }
    if (s.kind === "measure" && s.probe && role(s.probe) === "unused") checks.push({ level: "warn", text: `The sequence measures ${s.probe}, which isn't wired.` });
    if (s.kind === "relay" && !relayed.some((p) => role(p.name) === `relay${s.ch}`)) checks.push({ level: "warn", text: `The sequence switches relay ${s.ch}, which no probe is wired to (fine if it drives something else).` });
  }
  for (const d of dividers(fx, wiring, st)) {
    const c = st.meter.cal?.[d.probe];
    const ratio = (d.rt + d.rb) / d.rb;
    if (c && Math.abs(c.gain / ratio - 1) < 0.1) continue; // scaled for its divider (and maybe calibrated)
    checks.push({ level: "warn", text: `${d.probe} (${d.net}) is over the ADC's 3.3 V: put a divider on the interface board, ${d.label} (×${(1 / ratio).toFixed(3)}), and press "Scale for these dividers" so readings are multiplied back by ${ratio.toFixed(2)}.` });
  }
  if (!checks.some((c) => c.level !== "ok")) checks.push({ level: "ok", text: `${pads.length} probes wired, ${measured.length} measured, power and ground in place.` });

  return { pads, connectors, wires, checks };
}

export interface Divider { probe: string; net: string; rt: number; rb: number; label: string }
/** With the 3.3 V Numato ADC: a divider for every measured rail that could go over 3 V (10 % high).
 *  Nearest E24 top resistor over a 10 k bottom. */
export function dividers(fx: FixtureFile, wiring: Wiring, st: Station): Divider[] {
  if (st.meter.link !== "numato") return [];
  const out: Divider[] = [];
  for (const p of fx.probes) {
    const r = wiring[p.name] ?? "measure";
    if (r === "ground" || r === "unused" || !st.meter.map[p.name]) continue;
    const v = nominal(p.net);
    if (v == null || v * 1.1 <= 3.3) continue;
    const k = 3.0 / (v * 1.1), rb = 10000, rt = e24(rb * (1 / k - 1));
    out.push({ probe: p.name, net: p.net, rt, rb, label: `${ohms(rt)} over ${ohms(rb)}` });
  }
  return out;
}

/* ---------- exports ---------- */

const csv = (rows: string[][]) => rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";

export function pinoutCsv(b: InterfaceBoard) {
  return csv([["connector", "part", "pin", "signal", "net", "goes to"], ...b.connectors.flatMap((c) => c.pins.map((p) => [c.ref, c.part, String(p.n), p.signal, p.net, p.to]))]);
}
export function wireListCsv(b: InterfaceBoard) {
  return csv([["from", "to", "net", "gauge", "colour"], ...b.wires.map((w) => [w.from, w.to, w.net, w.gauge, w.color])]);
}
/** Every net and what it touches: the start of the interface PCB's schematic. */
export function netlist(b: InterfaceBoard) {
  const nets = new Map<string, string[]>();
  const add = (net: string, node: string) => { if (net) (nets.get(net) ?? nets.set(net, []).get(net)!).push(node); };
  for (const p of b.pads) add(p.net, p.name);
  for (const c of b.connectors) for (const p of c.pins) add(p.net, `${c.ref}.${p.n}`);
  return nets;
}
export function interfaceJson(b: InterfaceBoard, fx: FixtureFile) {
  return JSON.stringify({
    format: "test-station-interface/1",
    board: fx.board,
    pads: b.pads,
    connectors: b.connectors,
    nets: Object.fromEntries(netlist(b)),
    wires: b.wires,
  }, null, 2);
}

/* ---------- KiCad ---------- */

/** Footprints from KiCad's standard libraries, for each part. Change them here, or in Pcbnew after import. */
export const FOOTPRINTS = {
  pad: "TestPoint:TestPoint_THTPad_D2.0mm_Drill1.0mm",
  idc: (rows: number) => `Connector_IDC:IDC-Header_2x${String(rows).padStart(2, "0")}_P2.54mm_Vertical`,
  terminal: (n: number) => `TerminalBlock_Phoenix:TerminalBlock_Phoenix_MKDS-1,5-${n}-5.08_1x${String(n).padStart(2, "0")}_P5.08mm_Horizontal`,
  header: (n: number) => `Connector_PinHeader_2.54mm:PinHeader_1x${String(n).padStart(2, "0")}_P2.54mm_Vertical`,
};

const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
/** A stable UUID-shaped id from a name, so re-exports update the same footprints. */
function uuidOf(name: string) {
  let h = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < name.length; i++) h = h.map((x, k) => Math.imul(x ^ name.charCodeAt(i), 16777619 + k * 2) >>> 0);
  const hex = h.map((x) => x.toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * The interface board as a KiCad netlist (the S-expression ".net" Eeschema exports, version "E").
 * In Pcbnew: File → Import → Netlist… brings in the footprints with their nets, ready to place and route.
 */
export function kicadNetlist(b: InterfaceBoard, fx: FixtureFile, date = new Date()) {
  const comps: { ref: string; value: string; footprint: string; part: string; description: string }[] = [
    ...b.pads.map((p) => ({ ref: p.name, value: `${p.probe} ${p.net}`, footprint: FOOTPRINTS.pad, part: "TestPoint", description: `Wire from probe ${p.probe}` })),
    ...b.connectors.map((c) => {
      const n = c.pins.length;
      const footprint = c.rows === 2 ? FOOTPRINTS.idc(n / 2) : /terminal/i.test(c.part) ? FOOTPRINTS.terminal(n) : FOOTPRINTS.header(n);
      return { ref: c.ref, value: c.name, footprint, part: c.rows === 2 ? `Conn_02x${String(n / 2).padStart(2, "0")}_Odd_Even` : `Conn_01x${String(n).padStart(2, "0")}`, description: c.part };
    }),
  ];
  const nodes = new Map<string, { ref: string; pin: string; fn: string }[]>();
  const add = (net: string, ref: string, pin: string, fn: string) => { if (net) (nodes.get(net) ?? nodes.set(net, []).get(net)!).push({ ref, pin, fn }); };
  for (const p of b.pads) add(p.net, p.name, "1", p.probe);
  for (const c of b.connectors) for (const p of c.pins) add(p.net, c.ref, String(p.n), p.signal);

  const L: string[] = [];
  L.push(`(export (version "E")`);
  L.push(`  (design`);
  L.push(`    (source ${q(`${fx.board} interface board`)})`);
  L.push(`    (date ${q(date.toISOString().replace("T", " ").slice(0, 19))})`);
  L.push(`    (tool "Test Station (primer factory)"))`);
  L.push(`  (components`);
  for (const c of comps) {
    L.push(`    (comp (ref ${q(c.ref)})`);
    L.push(`      (value ${q(c.value)})`);
    L.push(`      (footprint ${q(c.footprint)})`);
    L.push(`      (libsource (lib "Connector_Generic") (part ${q(c.part)}) (description ${q(c.description)}))`);
    L.push(`      (sheetpath (names "/") (tstamps "/"))`);
    L.push(`      (tstamps ${q(uuidOf(`${fx.board}/${c.ref}`))}))`);
  }
  L.push(`  )`);
  L.push(`  (nets`);
  let code = 1;
  for (const [net, ns] of nodes) {
    L.push(`    (net (code ${q(String(code++))}) (name ${q(net)})`);
    L.push(ns.map((n) => `      (node (ref ${q(n.ref)}) (pin ${q(n.pin)}) (pinfunction ${q(n.fn)}))`).join("\n") + ")");
  }
  L.push(`  )`);
  L.push(`)`);
  return L.join("\n") + "\n";
}
