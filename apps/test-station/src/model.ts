/**
 * The test station's data: the fixture (from Fixture Lab), the bench (which instruments,
 * how they're reached) and the sequence (what to do to each board).
 */
import type { Cal } from "./cal";

/* ---------- fixture.json, as Fixture Lab writes it ---------- */

export interface FixtureProbe { channel: number; name: string; net: string; fixture: [number, number]; board: [number, number]; pad: number }
export interface FixtureFile { format: string; board: string; side: string; probes: FixtureProbe[] }

export function readFixture(text: string): FixtureFile {
  const f = JSON.parse(text);
  if (!f || !Array.isArray(f.probes) || !String(f.format ?? "").startsWith("fixture-lab/")) throw new Error("Not a Fixture Lab fixture.json (no format \"fixture-lab/1\" or no probes).");
  return f as FixtureFile;
}

/* ---------- the sequence ---------- */

export type Kind = "interlock" | "psu" | "current" | "wait" | "measure" | "relay" | "mains" | "acCurrent" | "acVolts" | "uart" | "prompt";
export interface Step {
  id: string;
  kind: Kind;
  name: string;
  ch?: number;        // PSU or relay channel
  volts?: number;
  amps?: number;
  on?: boolean;       // PSU, relay, mains: on or off. acVolts: expect mains live (true) or dead (false)
  ms?: number;        // wait, or UART timeout
  probe?: string;     // measure: probe name from the fixture
  min?: number;       // limits; leave both empty to record only
  max?: number;
  send?: string;      // UART: line to send (empty: just listen)
  expect?: string;    // UART: regular expression the reply must match
  text?: string;      // operator prompt
}
export interface Sequence { name: string; board: string; stopOnFail: boolean; steps: Step[] }

export const KINDS: { kind: Kind; label: string; hint: string }[] = [
  { kind: "interlock", label: "Lid closed", hint: "Check the lid switch before anything is powered" },
  { kind: "psu", label: "Power supply", hint: "Set a channel's voltage and current limit, output on or off" },
  { kind: "current", label: "Supply current", hint: "Read a channel's current and check it against limits" },
  { kind: "wait", label: "Wait", hint: "Let rails settle or firmware boot" },
  { kind: "measure", label: "Measure a probe", hint: "DC volts on a probe, against the GND probe" },
  { kind: "relay", label: "Relay", hint: "Switch a relay: a load, a button press, a jumper" },
  { kind: "mains", label: "AC mains", hint: "Switch AC to the board (interlocked)" },
  { kind: "acCurrent", label: "Mains current", hint: "Read the current clamp (A rms) and check it against limits" },
  { kind: "acVolts", label: "Mains voltage", hint: "Check mains is live, or dead, at the board; with a measuring sensor, check its V rms too" },
  { kind: "uart", label: "UART", hint: "Send a line and wait for a reply that matches" },
  { kind: "prompt", label: "Operator check", hint: "Ask the operator to look at something: pass or fail" },
];

let seq = 0;
export const newId = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

/** "3V3" → 3.3, "1V8" → 1.8, "5VA" → 5, "+12V" → 12, "VCC_3V3" → 3.3; GND and signals → null. */
export function nominal(net: string): number | null {
  if (/^(A|D|P)?GND/i.test(net)) return null;
  const m = /(?:^|[^A-Z0-9])?(\d{1,2})V(\d{0,2})(?![0-9])/i.exec(net);
  if (!m) return null;
  return parseFloat(`${m[1]}.${m[2] || "0"}`);
}
export const isGround = (net: string) => /^(A|D|P)?GND\b|^GND|^VSS$/i.test(net);

/** A first sequence for a fixture: power up, check the current, measure every rail, talk to the firmware. */
export function defaultSequence(fx: FixtureFile): Sequence {
  const steps: Step[] = [
    { id: newId(), kind: "interlock", name: "Lid closed" },
    { id: newId(), kind: "psu", name: "Power the board: 5 V, 0.5 A limit", ch: 1, volts: 5, amps: 0.5, on: true },
    { id: newId(), kind: "wait", name: "Let the rails settle", ms: 500 },
    { id: newId(), kind: "current", name: "Supply current", ch: 1, min: 0.02, max: 0.4 },
  ];
  for (const p of fx.probes) {
    if (isGround(p.net)) continue;
    const v = nominal(p.net);
    steps.push(v != null
      ? { id: newId(), kind: "measure", name: `${p.net} rail`, probe: p.name, min: +(v * 0.95).toFixed(3), max: +(v * 1.05).toFixed(3) }
      : { id: newId(), kind: "measure", name: `${p.net || p.name} (record)`, probe: p.name });
  }
  steps.push(
    { id: newId(), kind: "uart", name: "Firmware boots", send: "", expect: "READY", ms: 3000 },
    { id: newId(), kind: "uart", name: "Firmware version", send: "VER?", expect: "^VER \\d+\\.\\d+\\.\\d+", ms: 1000 },
    { id: newId(), kind: "uart", name: "Self-test", send: "SELFTEST", expect: "^SELFTEST PASS", ms: 2000 },
    { id: newId(), kind: "psu", name: "Power off", ch: 1, volts: 5, amps: 0.5, on: false },
  );
  return { name: `${fx.board.replace(/\.[^.]+$/, "")} board test`, board: fx.board, stopOnFail: true, steps };
}

/* ---------- the bench ---------- */

export type Link = "sim" | "lan" | "serial";
export interface PsuCfg {
  link: Link; host: string; port: number; preset: string; set: string; out: string; measV: string; measI: string;
  gap?: number;   // ms to wait after each command: some supplies drop commands sent back to back
  baud?: number;  // RS-232 link: must match the supply's own setting
}
export interface MeterCfg {
  link: "sim" | "scanner" | "dmm-mux" | "numato";
  host: string; port: number; preset: string;
  cmd: string;                       // scanner: with {chan}; DMM: plain
  map: Record<string, string>;       // probe name → scanner channel, mux relay, or ADC input
  scale: number;                     // Numato: volts per count at the ADC pin (3.3/1023); dividers go in cal
  /** probe → gain and offset applied to every reading (see cal.ts); missing: raw reading as is */
  cal?: Record<string, Cal>;
}
export interface RelayCfg { link: "sim" | "numato"; interlock: number /* input that reads 1 with the lid shut */ }
export interface MainsCfg { link: "none" | "sim" | "relay" | "lan"; relay: number; host: string; port: number; volts: number; on: string; off: string }
/**
 * Measuring the mains side. Both are optional and independent of how mains is switched.
 *   Clamp: a current clamp around ONE conductor (live) feeding the board. Its low-voltage output
 *     goes to a spare channel of the DAQ scanner ("daq"), or to an instrument on the LAN ("lan":
 *     a DMM reading the clamp's output, or a power meter that reads amps itself).
 *     Reading × aPerV = amps rms (a 10 mV/A clamp is 100 A per V; an instrument reading amps is 1).
 *   Sense: is mains live at the board? An AC-present input module on a relay-board GPIO input
 *     ("gpio", yes or no), or a mains-rated meter on the LAN ("lan", V rms; below deadBelow is off).
 */
export interface AcCfg {
  clamp: { link: "none" | "sim" | "daq" | "lan"; host: string; port: number; cmd: string; chan: string; aPerV: number };
  sense: { link: "none" | "sim" | "gpio" | "lan"; host: string; port: number; cmd: string; gpio: number; deadBelow: number };
}
export interface UartCfg { link: "sim" | "serial"; baud: number; eol: "\r\n" | "\n" | "\r" }
export type Fault = "none" | "rail" | "current" | "uart" | "gain" | "welded";
export interface Station {
  psu: PsuCfg; meter: MeterCfg; relay: RelayCfg; mains: MainsCfg; ac: AcCfg; uart: UartCfg; bridge: string; fault: Fault;
  /** probe name → role on the interface board (see wiring.ts); missing: guessed from the nets */
  wiring?: Record<string, string>;
  /** the hardware kit picked on the Bring-up page (kits.ts) */
  kit?: string;
}

/** SCPI templates. {ch} channel, {v} volts, {i} amps, {ONOFF}/{onoff}. Lines run in order.
 *  Taken from each family's programming guide; check them against your instrument's manual. */
export const PSU_PRESETS: Record<string, Pick<PsuCfg, "port" | "set" | "out" | "measV" | "measI" | "gap"> & { name: string }> = {
  rigol: { name: "Rigol DP800 (DP832)", port: 5555, set: ":APPL CH{ch},{v},{i}", out: ":OUTP CH{ch},{ONOFF}", measV: ":MEAS:VOLT? CH{ch}", measI: ":MEAS:CURR? CH{ch}" },
  siglent: { name: "Siglent SPD3303X", port: 5025, set: "CH{ch}:VOLT {v}\nCH{ch}:CURR {i}", out: "OUTP CH{ch},{ONOFF}", measV: "MEAS:VOLT? CH{ch}", measI: "MEAS:CURR? CH{ch}", gap: 100 },
  keysight: { name: "Keysight E36300", port: 5025, set: "VOLT {v},(@{ch})\nCURR {i},(@{ch})", out: "OUTP {ONOFF},(@{ch})", measV: "MEAS:VOLT? (@{ch})", measI: "MEAS:CURR? (@{ch})" },
};
export const METER_PRESETS: Record<string, { name: string; link: MeterCfg["link"]; port: number; cmd: string }> = {
  daq970: { name: "Keysight DAQ970A / 34970A scanner", link: "scanner", port: 5025, cmd: "MEAS:VOLT:DC? AUTO,DEF,(@{chan})" },
  dmm: { name: "Bench DMM + mux relays", link: "dmm-mux", port: 5025, cmd: "MEAS:VOLT:DC?" },
};

/** AC volts on a DAQ970A / 34970A channel, and on a bench DMM: standard SCPI, check your model's manual. */
export const AC_DAQ_CMD = "MEAS:VOLT:AC? AUTO,DEF,(@{chan})";
export const AC_DMM_CMD = "MEAS:VOLT:AC?";
export const defaultAc = (): AcCfg => ({
  clamp: { link: "none", host: "192.168.1.53", port: 5025, cmd: AC_DAQ_CMD, chan: "120", aPerV: 100 },
  sense: { link: "none", host: "192.168.1.54", port: 5025, cmd: AC_DMM_CMD, gpio: 1, deadBelow: 30 },
});

export function defaultStation(fx?: FixtureFile): Station {
  const map: Record<string, string> = {};
  // scanner channels 101… in probe order (a DAQM901A card in slot 1), skipping ground: it's the common low
  fx?.probes.filter((p) => !isGround(p.net)).forEach((p, i) => { map[p.name] = String(101 + i); });
  return {
    psu: { link: "sim", host: "192.168.1.50", ...PSU_PRESETS.rigol, preset: "rigol" },
    meter: { link: "sim", host: "192.168.1.51", port: 5025, preset: "daq970", cmd: METER_PRESETS.daq970.cmd, map, scale: 3.3 / 1023 },
    relay: { link: "sim", interlock: 0 },
    mains: { link: "none", relay: 7, host: "192.168.1.52", port: 5025, volts: 230, on: "VOLT {v}\nOUTP ON", off: "OUTP OFF" },
    ac: defaultAc(),
    uart: { link: "sim", baud: 115200, eol: "\r\n" },
    bridge: "http://localhost:8765",
    fault: "none",
  };
}

/* ---------- results ---------- */

export type Status = "pass" | "fail" | "info" | "error" | "skip";
export interface Result {
  id: string; name: string; kind: Kind; status: Status; value?: string; limits?: string; ms: number; note?: string;
  /** measured value in base units (V, A) and its limits, for history statistics */
  num?: number; lo?: number; hi?: number; unit?: string;
}
export interface Run {
  serial: string; started: string; seconds: number; pass: boolean; aborted: boolean; results: Result[];
  /** set when the run is stored in history */
  id?: string; board?: string; lot?: string; sequence?: string; sim?: boolean;
  /** the sequence's version (operator.ts seqVersion): changes whenever a step or limit changes */
  seqVer?: string;
  /** the project (projects.ts) and the build and board version it was testing */
  project?: string; build?: string; version?: string;
}

export function reportCsv(runs: Run[]): string {
  const rows = [["serial", "build", "board version", "lot", "started", "result", "simulated", "sequence version", "step", "kind", "status", "value", "limits", "ms", "note"]];
  for (const r of runs) for (const s of r.results)
    rows.push([r.serial, r.build ?? "", r.version ?? "", r.lot ?? "", r.started, r.aborted ? "ABORTED" : r.pass ? "PASS" : "FAIL", r.sim ? "yes" : "no", r.seqVer ?? "", s.name, s.kind, s.status, s.value ?? "", s.limits ?? "", String(s.ms), s.note ?? ""]);
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";
}
