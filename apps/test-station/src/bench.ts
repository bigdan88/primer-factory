/**
 * The bench: one interface over every instrument, whatever it's connected through.
 *
 *   Web Serial (in the browser, Chrome/Edge): the board's UART, Numato relay / GPIO / ADC
 *     modules, and any SCPI instrument with a serial port.
 *   The local bridge (scripts/bridge.mjs): SCPI over LAN (raw socket), which a web page
 *     can't open itself.
 *   The simulator: a pretend bench and board, so the station runs with nothing plugged in.
 */
import type { FixtureFile, Station } from "./model";
import { isGround, nominal } from "./model";

export interface Bench {
  psuSet(ch: number, v: number, i: number): Promise<void>;
  psuOut(ch: number, on: boolean): Promise<void>;
  psuI(ch: number): Promise<number>;
  /** the supply's own voltage readback */
  psuV(ch: number): Promise<number>;
  /** send one command to an instrument and return its reply ("" for a SCPI command without "?") */
  raw(target: Target, cmd: string): Promise<string>;
  measure(probe: string): Promise<number>;
  relay(ch: number, on: boolean): Promise<void>;
  interlock(): Promise<boolean>;
  mains(on: boolean): Promise<void>;
  /** the current clamp's reading, A rms (throws when no clamp is set up) */
  acAmps(): Promise<number>;
  /** is mains live at the board, and its V rms when the sensor measures it; null when nothing senses it */
  acSense(): Promise<AcState | null>;
  uartSend(line: string): Promise<void>;
  /** wait for a received line matching re; resolves the line, or null on timeout */
  uartExpect(re: RegExp, ms: number, signal?: AbortSignal): Promise<string | null>;
  uartFlush(): void;
  /** everything off: called after every run, pass, fail or abort */
  safe(): Promise<void>;
}
export type Target = "psu" | "meter" | "relay" | "clamp" | "sense";
export interface AcState { live: boolean; volts?: number }
export type Log = (line: string, kind?: "tx" | "rx" | "info" | "warn") => void;

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("Aborted", "AbortError")); }, { once: true });
});
export { sleep };

/* ---------- lines: something you write text to and read lines from ---------- */

export interface Line {
  write(s: string): Promise<void>;
  /** wait until the received text satisfies pred, then take it */
  readUntil(pred: (buf: string) => number, ms: number): Promise<string>;
  drain(): string;
  onLine?: (l: string) => void;
}

/** A Web Serial port as a Line. */
export class SerialLine implements Line {
  private buf = "";
  private waiters: (() => void)[] = [];
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reading = true;
  onLine?: (l: string) => void;
  private lineAcc = "";
  constructor(public port: SerialPort) {}
  static async open(port: SerialPort, baud: number) {
    if (!port.readable) await port.open({ baudRate: baud });
    const l = new SerialLine(port);
    l.writer = port.writable!.getWriter();
    l.pump();
    return l;
  }
  private async pump() {
    const dec = new TextDecoder();
    while (this.reading && this.port.readable) {
      const reader = this.port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const t = dec.decode(value, { stream: true });
          this.buf += t;
          this.lineAcc += t;
          let k;
          while ((k = this.lineAcc.search(/\r?\n/)) >= 0) {
            const line = this.lineAcc.slice(0, k);
            this.lineAcc = this.lineAcc.slice(k + (this.lineAcc[k] === "\r" ? 2 : 1));
            if (line.trim()) this.onLine?.(line);
          }
          this.waiters.splice(0).forEach((w) => w());
        }
      } catch { /* device gone */ } finally { reader.releaseLock(); }
      if (!this.reading) break;
    }
  }
  async write(s: string) { await this.writer!.write(new TextEncoder().encode(s)); }
  drain() { const b = this.buf; this.buf = ""; return b; }
  readUntil(pred: (buf: string) => number, ms: number) {
    return new Promise<string>((res, rej) => {
      const t = setTimeout(() => { rej(new Error("timeout")); }, ms);
      const check = () => {
        const n = pred(this.buf);
        if (n >= 0) { clearTimeout(t); const out = this.buf.slice(0, n); this.buf = this.buf.slice(n); res(out); }
        else this.waiters.push(check);
      };
      check();
    });
  }
  async close() {
    this.reading = false;
    try { this.writer?.releaseLock(); await this.port.close(); } catch { /* already closed */ }
  }
}

/** One line ending in \n, or -1. */
const untilNewline = (b: string) => { const k = b.indexOf("\n"); return k < 0 ? -1 : k + 1; };

/** SCPI over a serial line: commands end in \n, a query reads one line. */
async function scpiSerial(line: Line, cmd: string, query: boolean, log: Log) {
  line.drain();
  log(cmd, "tx");
  await line.write(cmd + "\n");
  if (!query) return "";
  const r = (await line.readUntil(untilNewline, 2000)).trim();
  log(r, "rx");
  return r;
}

/** SCPI over LAN, through the local bridge. */
async function scpiBridge(bridge: string, host: string, port: number, cmd: string, query: boolean, log: Log) {
  log(`${host}:${port} ${cmd}`, "tx");
  let r: Response;
  try {
    r = await fetch(`${bridge.replace(/\/$/, "")}/scpi`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ host, port, cmd, query, timeout: 3000 }) });
  } catch {
    const hosted = !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    throw new Error(`Can't reach the bridge at ${bridge}. Start it on this PC with: npm run bridge -w apps/test-station${hosted ? ". From the hosted site the browser also has to allow this page to access devices on your local network (site settings → Local network access), or run the app locally." : ""}`);
  }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? `bridge: HTTP ${r.status}`);
  if (query) log(j.reply, "rx");
  return String(j.reply ?? "");
}

/** Numato modules echo the command, print the reply, then a ">" prompt. */
async function numato(line: Line, cmd: string, log: Log) {
  line.drain();
  log(cmd, "tx");
  await line.write(cmd + "\r");
  const raw = await line.readUntil((b) => { const k = b.indexOf(">"); return k < 0 ? -1 : k + 1; }, 1500);
  const lines = raw.replace(">", "").split(/\r?\n|\r/).map((s) => s.trim()).filter((s) => s && s !== cmd);
  const r = lines.pop() ?? "";
  if (r) log(r, "rx");
  return r;
}
/** Numato numbers relays 0–9 then A–V. */
const numatoIndex = (n: number) => (n < 10 ? String(n) : String.fromCharCode(55 + n));

const fill = (tpl: string, v: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? `{${k}}`));
const num = (s: string) => { const n = parseFloat(s.split(/[,;\s]/)[0]); if (!isFinite(n)) throw new Error(`not a number: "${s}"`); return n; };

/* ---------- the simulator ---------- */

/** A pretend board: rails come up when CH1 is between 4.5 and 5.5 V with enough current
 *  limit, the firmware prints READY after 300 ms and answers VER? and SELFTEST. */
export class SimBench implements Bench {
  private ch = new Map<number, { v: number; i: number; on: boolean }>();
  private relays = new Set<number>();
  private mainsOn = false;
  private bootAt = Infinity;
  private rx: string[] = [];
  private seed = 1;
  /** bring-up: the UART's TX is jumpered to its RX */
  loopback = false;
  /** bring-up: this probe's meter input is wired to PSU CH1 */
  loopProbe = "";
  /** bring-up: the lid is open */
  lidOpen = false;
  /** a welded contactor: once mains has been on, it stays live whatever the switch says */
  private stuckLive = false;
  constructor(private fx: FixtureFile, private fault: Station["fault"], private log: Log, private opt: SimOptions = {}) {}
  private noise() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed / 2147483647 - 0.5) * 2; }
  private alive() {
    const c = this.ch.get(1);
    return !!c && c.on && c.v >= 4.5 && c.v <= 5.5 && c.i >= 0.15 && this.fault !== "current";
  }
  async psuSet(ch: number, v: number, i: number) { const c = this.ch.get(ch) ?? { v: 0, i: 0, on: false }; this.ch.set(ch, { ...c, v, i }); this.log(`PSU CH${ch} ${v} V, ${i} A limit`, "tx"); }
  async psuOut(ch: number, on: boolean) {
    const c = this.ch.get(ch) ?? { v: 0, i: 0, on: false };
    this.ch.set(ch, { ...c, on });
    this.log(`PSU CH${ch} output ${on ? "ON" : "OFF"}`, "tx");
    if (ch === 1) {
      if (on && this.alive()) { this.bootAt = Date.now() + 300; this.rx = []; setTimeout(() => { if (this.alive() && this.fault !== "uart") this.rx.push("READY"); }, 300); }
      if (!on) this.bootAt = Infinity;
    }
  }
  async psuI(ch: number) {
    await sleep(30);
    const c = this.ch.get(ch);
    if (!c?.on) return 0;
    if (ch === 1 && this.fault === "current") return c.i; // shorted: sitting at the limit
    return ch === 1 && this.alive() ? 0.118 + this.noise() * 0.004 : 0.0003;
  }
  async psuV(ch: number) { await sleep(30); const c = this.ch.get(ch); return c?.on ? c.v * (1 + this.noise() * 0.0005) : Math.abs(this.noise()) * 0.002; }
  async raw(target: Target, cmd: string) {
    this.log(cmd, "tx");
    const live = this.mainsOn || this.stuckLive;
    const ac = target === "sense" && /VOLT:AC/i.test(cmd) ? (live ? this.mainsV() : 0.4).toFixed(2) : target === "clamp" && /VOLT:AC/i.test(cmd) ? (this.amps() / 100).toFixed(5) : null;
    const r = ac ?? (/^\*IDN\?/i.test(cmd) ? `SIMULATED,${target.toUpperCase()},0,1.0` : /^ver$/i.test(cmd) ? "SIM1.0" : /^gpio read/i.test(cmd) && target === "sense" ? (live ? "1" : "0") : cmd.includes("?") || /^gpio read/i.test(cmd) ? "0" : "");
    if (r) this.log(r, "rx");
    return r;
  }
  async measure(probe: string) {
    await sleep(40);
    const p = this.fx.probes.find((q) => q.name === probe);
    if (!p) throw new Error(`no probe ${probe} in the fixture`);
    if (probe === this.loopProbe) {
      const c = this.ch.get(1);
      const g = this.fault === "gain" && p.name === this.fx.probes.find((q) => nominal(q.net) === 3.3)?.name ? 1.07 : 1;
      return c?.on ? c.v * g * (1 + this.noise() * 0.002) : Math.abs(this.noise()) * 0.002;
    }
    if (!this.alive() || isGround(p.net)) return Math.abs(this.noise()) * 0.002;
    const v = nominal(p.net);
    const rails = this.fx.probes.filter((q) => nominal(q.net) != null);
    if (this.fault === "rail" && rails.length && p.name === (rails.find((q) => nominal(q.net)! < 2) ?? rails[0]).name) return v! * 0.84;
    // an uncalibrated channel: the meter reads 7 % high on the first 3.3 V rail
    if (this.fault === "gain" && v != null && p.name === rails.find((q) => nominal(q.net) === 3.3)?.name) return v * 1.07 * (1 + this.noise() * 0.004);
    if (v != null) return v * (1 + this.noise() * 0.008);
    return 1.65 + this.noise() * 0.01; // signals: mid-rail
  }
  async relay(ch: number, on: boolean) { on ? this.relays.add(ch) : this.relays.delete(ch); this.log(`relay ${ch} ${on ? "on" : "off"}`, "tx"); }
  async interlock() { await sleep(20); return !this.lidOpen; }
  async mains(on: boolean) {
    if (this.opt.mains === false) throw new Error("No AC mains switch is set up on the Bench page.");
    this.setMains(on);
    this.log(`AC mains ${on ? "ON" : "OFF"}`, "tx");
  }
  /** what the contactor's contacts do; the real bench calls it too, so the simulated sensors follow real switching */
  setMains(on: boolean) { if (on && this.fault === "welded") this.stuckLive = true; this.mainsOn = on; }
  private mainsV() { return (this.opt.mainsV ?? 230) * (1 + this.noise() * 0.01); }
  /** a pretend board on mains: about 14 W through its own supply */
  private amps() { return this.mainsOn || this.stuckLive ? (14 / (this.opt.mainsV ?? 230)) * (1 + this.noise() * 0.02) : Math.abs(this.noise()) * 0.002; }
  async acAmps() {
    if (this.opt.clamp === false) throw new Error("No current clamp is set up on the Bench page.");
    await sleep(40);
    return this.amps();
  }
  async acSense() {
    if (this.opt.sense === false) return null;
    await sleep(20);
    const live = this.mainsOn || this.stuckLive;
    return { live, volts: live ? this.mainsV() : Math.abs(this.noise()) * 0.5 };
  }
  async uartSend(line: string) {
    this.log(line, "tx");
    if (this.loopback) { this.rx.push(line); return; }
    if (!this.alive() || this.fault === "uart" || Date.now() < this.bootAt) return;
    const reply = line === "VER?" ? "VER 1.4.2" : line === "SELFTEST" ? "SELFTEST PASS" : line === "*IDN?" ? "DEMO-FW,SIM,0001,1.4.2" : `ERR unknown command ${line}`;
    setTimeout(() => this.rx.push(reply), line === "SELFTEST" ? 400 : 60);
  }
  async uartExpect(re: RegExp, ms: number, signal?: AbortSignal) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const k = this.rx.findIndex((l) => re.test(l));
      if (k >= 0) { const [l] = this.rx.splice(0, k + 1).slice(-1); this.log(l, "rx"); return l; }
      await sleep(20, signal);
    }
    return null;
  }
  uartFlush() { this.rx = []; }
  async safe() {
    for (const ch of this.ch.keys()) await this.psuOut(ch, false);
    if (this.mainsOn) await this.mains(false);
    for (const r of [...this.relays]) await this.relay(r, false);
  }
}

export interface SimOptions { mainsV?: number; mains?: boolean; clamp?: boolean; sense?: boolean }
/** The simulator, told which mains parts this station has. */
export const simBench = (st: Station, fx: FixtureFile, log: Log) => new SimBench(fx, st.fault, log, {
  mainsV: st.mains.volts, mains: st.mains.link !== "none", clamp: (st.ac?.clamp.link ?? "none") !== "none", sense: (st.ac?.sense.link ?? "none") !== "none",
});

/* ---------- the real bench ---------- */

export interface Ports { psu?: Line; meter?: Line; relay?: Line; uart?: Line }

/** A bench made of real instruments, with the simulator standing in for any left on "sim". */
export function realBench(st: Station, fx: FixtureFile, ports: Ports, log: Log): Bench {
  const sim = simBench(st, fx, log);
  const ac = st.ac ?? { clamp: { link: "none" }, sense: { link: "none" } } as Station["ac"];
  const need = (l: Line | undefined, what: string) => { if (!l) throw new Error(`${what} isn't connected. Connect it on the Bench page.`); return l; };

  const psu = async (cmd: string, query = false) => {
    const lines = cmd.split("\n").filter(Boolean);
    let r = "";
    for (const c of lines) {
      r = st.psu.link === "lan" ? await scpiBridge(st.bridge, st.psu.host, st.psu.port, c, query, log) : await scpiSerial(need(ports.psu, "The power supply"), c, query, log);
      if (st.psu.gap) await sleep(st.psu.gap);
    }
    return r;
  };
  const relaysOn = new Set<number>();
  const relayBoard = async (n: number, on: boolean) => {
    if (st.relay.link === "sim") return sim.relay(n, on);
    on ? relaysOn.add(n) : relaysOn.delete(n);
    await numato(need(ports.relay, "The relay board"), `relay ${on ? "on" : "off"} ${numatoIndex(n)}`, log);
  };
  const muxed = new Set<number>();
  const meterQuery = (cmd: string) => st.meter.link === "numato"
    ? numato(need(ports.meter, "The ADC module"), cmd, log)
    : ports.meter ? scpiSerial(ports.meter, cmd, true, log) : scpiBridge(st.bridge, st.meter.host, st.meter.port, cmd, true, log);
  const sendLine = async (s: string) => { const u = need(ports.uart, "The board's UART"); log(s, "tx"); await u.write(s + st.uart.eol); };
  const pending: string[] = [];
  if (ports.uart) ports.uart.onLine = (l) => { pending.push(l); log(l, "rx"); };

  const bench: Bench = {
    psuSet: (ch, v, i) => (st.psu.link === "sim" ? sim.psuSet(ch, v, i) : psu(fill(st.psu.set, { ch, v, i })).then(() => {})),
    psuOut: (ch, on) => (st.psu.link === "sim" ? sim.psuOut(ch, on) : psu(fill(st.psu.out, { ch, ONOFF: on ? "ON" : "OFF", onoff: on ? "on" : "off" })).then(() => {})),
    psuI: async (ch) => (st.psu.link === "sim" ? sim.psuI(ch) : num(await psu(fill(st.psu.measI, { ch }), true))),
    psuV: async (ch) => (st.psu.link === "sim" ? sim.psuV(ch) : num(await psu(fill(st.psu.measV, { ch }), true))),
    async raw(target, cmd) {
      const q = cmd.includes("?");
      if (target === "clamp") return ac.clamp.link === "sim" || ac.clamp.link === "none" ? sim.raw(target, cmd) : ac.clamp.link === "daq" ? scpiBridge(st.bridge, st.meter.host, st.meter.port, cmd, q, log) : scpiBridge(st.bridge, ac.clamp.host, ac.clamp.port, cmd, q, log);
      if (target === "sense") return ac.sense.link === "lan" ? scpiBridge(st.bridge, ac.sense.host, ac.sense.port, cmd, q, log)
        : ac.sense.link === "gpio" && st.relay.link !== "sim" ? numato(need(ports.relay, "The relay board"), cmd, log) : sim.raw(target, cmd);
      if (target === "psu") return st.psu.link === "sim" ? sim.raw(target, cmd) : psu(cmd, q);
      if (target === "relay") return st.relay.link === "sim" ? sim.raw(target, cmd) : numato(need(ports.relay, "The relay board"), cmd, log);
      if (st.meter.link === "sim") return sim.raw(target, cmd);
      if (st.meter.link === "numato") return numato(need(ports.meter, "The ADC module"), cmd, log);
      return ports.meter ? scpiSerial(ports.meter, cmd, q, log) : scpiBridge(st.bridge, st.meter.host, st.meter.port, cmd, q, log);
    },
    async measure(probe) {
      const m = st.meter;
      if (m.link === "sim") return sim.measure(probe);
      const chan = m.map[probe];
      if (chan == null || chan === "") throw new Error(`Probe ${probe} isn't wired to a meter channel. Set it in the probe wiring table.`);
      if (m.link === "scanner") return num(await meterQuery(fill(m.cmd, { chan })));
      if (m.link === "numato") return num(await meterQuery(`adc read ${chan}`)) * m.scale;
      // DMM through mux relays: break before make
      for (const r of [...muxed]) { await relayBoard(r, false); muxed.delete(r); }
      const r = parseInt(chan, 10);
      await relayBoard(r, true); muxed.add(r);
      await sleep(20);
      return num(await meterQuery(m.cmd));
    },
    relay: relayBoard,
    async interlock() {
      if (st.relay.link === "sim") return sim.interlock();
      return (await numato(need(ports.relay, "The relay board"), `gpio read ${st.relay.interlock}`, log)).trim() === "1";
    },
    async mains(on) {
      const m = st.mains;
      if (m.link === "none") throw new Error("No AC mains switch is set up on the Bench page.");
      if (m.link === "sim") return sim.mains(on);
      sim.setMains(on); // simulated sensors follow the real switch
      if (m.link === "relay") return relayBoard(m.relay, on);
      for (const c of fill(on ? m.on : m.off, { v: m.volts }).split("\n").filter(Boolean)) await scpiBridge(st.bridge, m.host, m.port, c, false, log);
    },
    async acAmps() {
      const c = ac.clamp;
      if (c.link === "none" || c.link === "sim") return sim.acAmps();
      if (c.link === "daq" && st.meter.link !== "scanner") throw new Error("The clamp is set to a DAQ channel, but the meter isn't a DAQ scanner. Pick the clamp's link again on the Bench page.");
      const reading = num(await bench.raw("clamp", fill(c.cmd, { chan: c.chan })));
      return Math.abs(reading) * c.aPerV;
    },
    async acSense() {
      const s = ac.sense;
      if (s.link === "none" || s.link === "sim") return sim.acSense();
      if (s.link === "gpio") {
        if (st.relay.link === "sim") return sim.acSense();
        return { live: (await bench.raw("sense", `gpio read ${s.gpio}`)).trim() === "1" };
      }
      const v = Math.abs(num(await bench.raw("sense", s.cmd)));
      return { live: v >= s.deadBelow, volts: v };
    },
    uartSend: (s) => (st.uart.link === "sim" ? sim.uartSend(s) : sendLine(s)),
    async uartExpect(re, ms, signal) {
      if (st.uart.link === "sim") return sim.uartExpect(re, ms, signal);
      const end = Date.now() + ms;
      while (Date.now() < end) {
        const k = pending.findIndex((l) => re.test(l));
        if (k >= 0) return pending.splice(0, k + 1).pop()!;
        await sleep(20, signal);
      }
      return null;
    },
    uartFlush() { if (st.uart.link === "sim") sim.uartFlush(); else { pending.length = 0; ports.uart?.drain(); } },
    async safe() {
      // every step tolerant: one dead instrument mustn't stop the others being switched off
      const tryIt = async (f: () => Promise<unknown>, what: string) => { try { await f(); } catch (e) { log(`Couldn't switch off ${what}: ${(e as Error).message}`, "warn"); } };
      if (st.mains.link !== "none") await tryIt(() => bench.mains(false), "AC mains");
      for (const ch of [1, 2, 3]) await tryIt(() => bench.psuOut(ch, false), `PSU CH${ch}`);
      for (const r of [...relaysOn]) await tryIt(() => relayBoard(r, false), `relay ${r}`);
      muxed.clear();
      await sim.safe();
    },
  };
  return bench;
}
