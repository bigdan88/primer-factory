/**
 * Bring-up: prove each instrument works, one at a time, before a board goes on the fixture.
 *
 * Every check is safe on its own: it asks before doing anything you have to wire or watch,
 * keeps the supply at a few volts with a tight current limit, never switches AC mains on,
 * and the bench is made safe after each check whatever happens.
 */
import type { Bench, Log } from "./bench";
import { sleep } from "./bench";
import type { FixtureFile, Sequence, Station } from "./model";
import { isGround } from "./model";
import { fromPoints, drift, type Cal } from "./cal";
import { buildInterface, defaultWiring, type Wiring } from "./wiring";
import { relayClashes } from "./kits";
import { needsBridge } from "./workflow";

export type CheckStatus = "pass" | "warn" | "fail" | "skip" | "error";
export interface CheckOutcome { status: CheckStatus; detail: string; cal?: { probe: string; cal: Cal } }
export interface CheckResult extends CheckOutcome { id: string; at: string }

/** Hooks only the simulator has: they stand in for the things you'd do with your hands. */
export interface SimHands { lid(open: boolean): void; loopback(on: boolean): void; loopProbe(probe: string): void }

export interface Ctx {
  bench: Bench; st: Station; fx: FixtureFile; seq: Sequence;
  ask(text: string): Promise<boolean>;
  log: Log;
  probe: string;            // the meter channel to loop back
  hands?: SimHands;
  signal?: AbortSignal;
}

export interface Check {
  id: string;
  group: "Setup" | "Power supply" | "Meter" | "Relays" | "AC mains" | "UART";
  title: string;
  why: string;
  /** a reason to skip, or null to run */
  skip(st: Station, seq: Sequence): string | null;
  run(c: Ctx): Promise<CheckOutcome>;
}

const fmtV = (v: number) => `${v.toFixed(3)} V`;
const FAMILY: Record<string, RegExp> = { rigol: /RIGOL/i, siglent: /SIGLENT/i, keysight: /KEYSIGHT|AGILENT/i };

export const measuredProbes = (fx: FixtureFile, st: Station) => fx.probes.filter((p) => !isGround(p.net) && st.meter.map[p.name]);

/** Every relay the station uses, and what for. */
export function relaysInUse(st: Station, seq: Sequence): { n: number; what: string }[] {
  const m = new Map<number, string>();
  const add = (n: number, w: string) => { if (Number.isFinite(n) && !m.has(n)) m.set(n, w); };
  for (const s of seq.steps) if (s.kind === "relay" && s.ch != null) add(s.ch, s.name);
  for (const [probe, role] of Object.entries(st.wiring ?? {})) if (role.startsWith("relay")) add(parseInt(role.slice(5), 10), `relay role on ${probe}`);
  if (st.mains.link === "relay") add(st.mains.relay, "AC mains contactor coil (nothing on its contacts)");
  if (st.meter.link === "dmm-mux") for (const [probe, ch] of Object.entries(st.meter.map)) if (ch !== "") add(parseInt(ch, 10), `mux: ${probe} to the DMM`);
  return [...m].sort((a, b) => a[0] - b[0]).map(([n, what]) => ({ n, what }));
}

/** The two supply voltages for a loopback: well inside the channel's range. */
export function loopVolts(st: Station, probe: string): [number, number] {
  if (st.meter.link === "numato") {
    const fs = 3.3 * (st.meter.cal?.[probe]?.nominal ?? 1);
    return [+(0.15 * fs).toFixed(2), +Math.min(12, 0.75 * fs).toFixed(2)];
  }
  return [1, 5];
}

/** a clamp reading above this with AC off is an offset or a mistake, not noise */
export const CLAMP_ZERO_A = 0.05;

/** Mains sensor settings that collide with something else on the station. */
export function acClashes(st: Station): string[] {
  const out: string[] = [];
  if (st.ac.clamp.link === "daq") {
    if (st.meter.link !== "scanner") out.push("The clamp is set to a DAQ channel, but the meter isn't a DAQ scanner.");
    const p = Object.entries(st.meter.map).find(([, ch]) => ch === st.ac.clamp.chan);
    if (p) out.push(`DAQ channel ${st.ac.clamp.chan} is both the clamp and probe ${p[0]}.`);
    if (!(st.ac.clamp.aPerV > 0)) out.push("Set the clamp's A per V.");
  }
  if (st.ac.clamp.link === "lan" && !(st.ac.clamp.aPerV > 0)) out.push("Set the clamp's A per V.");
  if (st.ac.sense.link === "gpio" && st.ac.sense.gpio === st.relay.interlock) out.push(`GPIO ${st.ac.sense.gpio} is both the lid switch and mains detection.`);
  return out;
}

export const CHECKS: Check[] = [
  {
    id: "setup", group: "Setup", title: "Bench settings make sense",
    why: "Relay numbers used twice, missing meter channels, or a bridge that isn't running stop everything else.",
    skip: () => null,
    async run({ st, seq, fx }) {
      const problems = relayClashes(st, seq);
      const unmapped = fx.probes.filter((p) => !isGround(p.net) && !st.meter.map[p.name]).map((p) => p.name);
      if (unmapped.length) problems.push(`No meter input for ${unmapped.join(", ")}.`);
      problems.push(...acClashes(st));
      const sims = (["psu", "meter", "relay", "uart"] as const).filter((k) => st[k].link === "sim");
      if (needsBridge(st)) {
        try {
          const r = await fetch(`${st.bridge.replace(/\/$/, "")}/ping`);
          if (!r.ok) problems.push(`The bridge answered HTTP ${r.status}.`);
        } catch { problems.push(`Can't reach the bridge at ${st.bridge}. Start it with: npm run bridge -w apps/test-station`); }
      }
      if (problems.length) return { status: "fail", detail: problems.join(" ") };
      return { status: sims.length ? "warn" : "pass", detail: sims.length ? `OK, but ${sims.join(", ")} ${sims.length === 1 ? "is" : "are"} still on sim.` : "Relays, meter channels and links are consistent." };
    },
  },
  {
    id: "psu-idn", group: "Power supply", title: "Supply answers",
    why: "Proves the link (address and port, or serial port and baud) before anything is switched.",
    skip: () => null,
    async run({ bench, st }) {
      const id = (await bench.raw("psu", "*IDN?")).trim();
      if (!id) return { status: "fail", detail: "No reply to *IDN?. Check the address and port (LAN) or the baud (RS-232)." };
      const fam = FAMILY[st.psu.preset];
      if (fam && !fam.test(id) && !/^SIMULATED/.test(id)) return { status: "warn", detail: `${id}: not the ${st.psu.preset} family the commands are set for. Pick its model on the Bench page.` };
      return { status: "pass", detail: id };
    },
  },
  {
    id: "psu-off", group: "Power supply", title: "Outputs switch off",
    why: "The station's safe state: every run ends by switching the outputs off.",
    skip: () => null,
    async run({ bench }) {
      for (const ch of [1, 2]) await bench.psuOut(ch, false);
      await sleep(300);
      const v = await bench.psuV(1);
      return v < 0.2 ? { status: "pass", detail: `CH1 reads ${fmtV(v)} with the output off.` } : { status: "fail", detail: `CH1 still reads ${fmtV(v)} after OUTP OFF. Check the output command on the Bench page.` };
    },
  },
  {
    id: "psu-out", group: "Power supply", title: "1 V out, read back",
    why: "Checks the set, output and measure commands on CH1 with nothing connected: 1 V, 50 mA limit.",
    skip: () => null,
    async run({ bench, ask }) {
      if (!(await ask("Nothing on the supply's outputs and no board on the fixture?"))) return { status: "skip", detail: "Skipped: disconnect the outputs first." };
      await bench.psuSet(1, 1, 0.05);
      await bench.psuOut(1, true);
      await sleep(700);
      const v = await bench.psuV(1), i = await bench.psuI(1);
      await bench.psuOut(1, false);
      const ok = Math.abs(v - 1) <= 0.05, idle = i < 0.005;
      return { status: ok && idle ? "pass" : "fail", detail: `CH1 read ${fmtV(v)}, ${(i * 1000).toFixed(1)} mA${ok ? "" : ": expected 0.95–1.05 V, check the set command"}${idle ? "" : ": current with nothing connected, check the outputs"}.` };
    },
  },
  {
    id: "meter-idn", group: "Meter", title: "Meter answers",
    why: "Proves the meter's link: SCPI *IDN? for a DAQ or DMM, ver for the Numato ADC.",
    skip: () => null,
    async run({ bench, st }) {
      const id = (await bench.raw("meter", st.meter.link === "numato" ? "ver" : "*IDN?")).trim();
      return id ? { status: "pass", detail: id } : { status: "fail", detail: "No reply. Check the meter's address, port or serial port." };
    },
  },
  {
    id: "meter-loop", group: "Meter", title: "Loopback: supply into one meter channel",
    why: "Wiring a known voltage into one channel checks the channel map, the meter command and any divider in one go. Two points give a first calibration.",
    skip: () => null,
    async run({ bench, st, fx, seq, ask, probe, hands }) {
      const chan = st.meter.map[probe];
      if (!chan) return { status: "fail", detail: `${probe} has no meter input.` };
      const wiring: Wiring = { ...defaultWiring(fx, seq), ...(st.wiring as Wiring | undefined) };
      const j1 = buildInterface(fx, wiring, st, seq).connectors.find((c) => c.ref === "J1");
      const pin = j1?.pins.find((p) => p.signal.endsWith(`· ${probe}`));
      const where = pin ? `J1 pin ${pin.n} (and CH1 − to J1 pin ${pin.n + 1})` : `${probe}'s meter input ${chan}`;
      if (!(await ask(`No board on the fixture. Wire PSU CH1 + to ${where}. Done?`))) return { status: "skip", detail: "Skipped: wire the loopback first." };
      hands?.loopProbe(probe);
      const [v1, v2] = loopVolts(st, probe);
      const pts = [];
      await bench.psuSet(1, v1, 0.02);
      await bench.psuOut(1, true);
      for (const v of [v1, v2]) {
        await bench.psuSet(1, v, 0.02);
        await sleep(500);
        const ref = await bench.psuV(1), raw = await bench.measure(probe);
        pts.push({ raw, ref });
      }
      await bench.psuOut(1, false);
      const c = fromPoints(pts, st.meter.cal?.[probe]);
      c.how = `2-point loopback against the supply's readback`;
      const d = drift(c);
      const read = pts.map((p) => `${fmtV(p.ref)} → ${fmtV(p.raw)}`).join(", ");
      const expect = c.nominal && c.nominal !== 1 ? ` (expected ×${c.nominal.toFixed(3)} for the divider)` : "";
      if (Math.abs(d) <= 0.02) return { status: "pass", detail: `${read}: gain ×${c.gain.toFixed(4)}${expect}, offset ${fmtV(c.offset)}.`, cal: { probe, cal: c } };
      if (Math.abs(d) <= 0.1) return { status: "warn", detail: `${read}: gain ×${c.gain.toFixed(4)}${expect}, ${(d * 100).toFixed(1)} % off. Save it as a calibration, or calibrate against a better meter.`, cal: { probe, cal: c } };
      return { status: "fail", detail: `${read}: gain ×${c.gain.toFixed(4)}${expect}, ${(d * 100).toFixed(0)} % off. Check the wire is on the right channel, the meter's range, and the divider.` };
    },
  },
  {
    id: "relays", group: "Relays", title: "Each relay clicks",
    why: "Every relay the sequence, the mux or the mains contactor uses, switched one at a time.",
    skip: (st, seq) => (relaysInUse(st, seq).length ? null : "The station uses no relays."),
    async run({ bench, st, seq, ask }) {
      const bad: string[] = [];
      for (const r of relaysInUse(st, seq)) {
        await bench.relay(r.n, true); await sleep(400); await bench.relay(r.n, false);
        if (!(await ask(`Did relay ${r.n} (${r.what}) click, or its LED flash?`))) bad.push(String(r.n));
      }
      const n = relaysInUse(st, seq).length;
      return bad.length ? { status: "fail", detail: `Relay ${bad.join(", ")} didn't switch. Check the relay numbering (Numato counts from 0) and the module's supply.` } : { status: "pass", detail: `${n} relay${n === 1 ? "" : "s"} switched.` };
    },
  },
  {
    id: "lid", group: "Relays", title: "Lid switch reads open and closed",
    why: "The interlock: AC mains can't go on with the lid open, and a run stops if it opens.",
    skip: () => null,
    async run({ bench, ask, hands }) {
      if (!(await ask("Open the lid. Is it open?"))) return { status: "skip", detail: "Skipped." };
      hands?.lid(true);
      const open = await bench.interlock();
      if (!(await ask("Close the lid. Is it closed?"))) return { status: "skip", detail: "Skipped." };
      hands?.lid(false);
      const closed = await bench.interlock();
      if (!open && closed) return { status: "pass", detail: "Reads open, then closed." };
      return { status: "fail", detail: `Read ${open ? "closed" : "open"} with the lid open and ${closed ? "closed" : "open"} with it closed. ${open && closed ? "Stuck closed: check the GPIO number and the switch wiring." : !open && !closed ? "Stuck open: check the switch is normally open and wired to GPIO and GND." : "Backwards: use the switch's other contact."}` };
    },
  },
  {
    id: "ac-zero", group: "AC mains", title: "With AC off: dead, and the clamp near zero",
    why: "Reads the mains sensors with AC switched off: detection must say dead, and the clamp must read about 0 A. Never switches AC on.",
    skip: (st) => (st.ac.clamp.link === "none" && st.ac.sense.link === "none" ? "No current clamp or voltage detection is set up." : null),
    async run({ bench, st }) {
      if (st.mains.link !== "none") await bench.mains(false);
      await sleep(300);
      const out: string[] = [];
      let status: CheckStatus = "pass";
      const sense = await bench.acSense();
      if (sense) {
        if (sense.live) return { status: "fail", detail: `Mains reads LIVE with AC switched off${sense.volts != null ? ` (${sense.volts.toFixed(1)} V)` : ""}. Don't touch the fixture: isolate the station and check the contactor and the sensor's wiring.` };
        out.push(`Reads dead${sense.volts != null ? ` (${sense.volts.toFixed(2)} V)` : ""}.`);
      }
      if (st.ac.clamp.link !== "none") {
        const a = await bench.acAmps();
        if (a > CLAMP_ZERO_A) { status = "warn"; out.push(`The clamp reads ${(a * 1000).toFixed(0)} mA with AC off. Zero the clamp (most have a zero button), check A per V, and that it isn't round a cable that's carrying current.`); }
        else out.push(`Clamp reads ${(a * 1000).toFixed(1)} mA.`);
      }
      return { status, detail: out.join(" ") };
    },
  },
  {
    id: "uart-loop", group: "UART", title: "UART loopback",
    why: "A jumper from TXD to RXD sends every line straight back: proves the port, baud and line ending.",
    skip: () => null,
    async run({ bench, ask, hands }) {
      if (!(await ask("No board. Put a jumper between J3 pin 4 (TXD) and pin 5 (RXD). Done?"))) return { status: "skip", detail: "Skipped: fit the jumper first." };
      hands?.loopback(true);
      const token = `BRINGUP-${Math.floor(Math.random() * 1e6)}`;
      bench.uartFlush();
      await bench.uartSend(token);
      const got = await bench.uartExpect(new RegExp(token), 1000);
      hands?.loopback(false);
      return got ? { status: "pass", detail: `Sent and received ${token}. Remove the jumper.` } : { status: "fail", detail: "Nothing came back. Check the port, that the jumper is on pins 4 and 5, and that the cable is the 3.3 V one." };
    },
  },
];

/** Run one check, always leaving the bench safe. */
export async function runCheck(check: Check, c: Ctx): Promise<CheckResult> {
  const at = new Date().toISOString();
  const why = check.skip(c.st, c.seq);
  if (why) return { id: check.id, at, status: "skip", detail: why };
  try { return { id: check.id, at, ...(await check.run(c)) }; }
  catch (e) { return { id: check.id, at, status: "error", detail: (e as Error).message }; }
  finally {
    c.hands?.loopback(false); c.hands?.loopProbe(""); c.hands?.lid(false);
    try { await c.bench.safe(); } catch (e) { c.log(`Couldn't make the bench safe: ${(e as Error).message}`, "warn"); }
  }
}

export function bringupReport(results: Record<string, CheckResult>, st: Station, fx: FixtureFile, kit?: string) {
  const L = [`# Test station bring-up: ${fx.board}`, "", `Kit: ${kit ?? "custom"}  `, `Supply: ${st.psu.preset} over ${st.psu.link}  `, `Meter: ${st.meter.link}${st.meter.link === "scanner" || st.meter.link === "dmm-mux" ? ` (${st.meter.preset})` : ""}  `, `Relays: ${st.relay.link} · UART: ${st.uart.link} ${st.uart.baud} baud`, "", "| Check | Result | Detail | When |", "|---|---|---|---|"];
  for (const c of CHECKS) {
    const r = results[c.id];
    L.push(`| ${c.group}: ${c.title} | ${r ? r.status.toUpperCase() : "not run"} | ${(r?.detail ?? "").replace(/\|/g, "/")} | ${r?.at.replace("T", " ").slice(0, 19) ?? ""} |`);
  }
  return L.join("\n") + "\n";
}
