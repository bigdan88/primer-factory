/** Runs the default sequence on the simulated bench: a good board passes, each fault fails at
 *  the right step, Abort works, and the bench is always made safe. Run: npm run check:station -w apps/test-station */
import { readFileSync } from "fs";
import { readFixture, defaultSequence, defaultStation, nominal, type Fault } from "../src/model";
import { SimBench } from "../src/bench";
import { runSequence } from "../src/runner";
import { defaultWiring, buildInterface, netlist, pinoutCsv, kicadNetlist } from "../src/wiring";

let fails = 0;
const ok = (c: boolean, what: string) => { console.log(`${c ? "ok  " : "FAIL"} ${what}`); if (!c) fails++; };

ok(nominal("3V3") === 3.3 && nominal("1V8") === 1.8 && nominal("12VA") === 12 && nominal("14V") === 14 && nominal("VCC_3V3") === 3.3, "rail voltages from net names");
ok(nominal("GND") === null && nominal("VCOMAD") === null && nominal("CVIN_ADC1") === null, "grounds and signals have no nominal");

const fx = readFixture(readFileSync("public/samples/elkpi-fixture.json", "utf8"));
const seq = defaultSequence(fx);
ok(seq.steps.filter((s) => s.kind === "measure").length === 9, `one measure step per non-ground probe (${seq.steps.filter((s) => s.kind === "measure").length})`);
ok(Object.keys(defaultStation(fx).meter.map).length === 9, "scanner channels for the nine non-ground probes");

const go = async (fault: Fault, abortAfter?: number) => {
  const lines: string[] = [];
  const bench = new SimBench(fx, fault, (l) => lines.push(l));
  const ac = new AbortController();
  if (abortAfter != null) setTimeout(() => ac.abort(), abortAfter);
  const run = await runSequence(seq, bench, "SN1", { log: (l) => lines.push(l), step() {}, prompt: async () => true }, ac.signal);
  return { run, lines };
};

const good = await go("none");
ok(good.run.pass, `good board passes (${good.run.results.filter((r) => r.status !== "pass" && r.status !== "info").map((r) => r.name).join(", ")})`);
ok(good.lines.some((l) => /Making the bench safe/.test(l)) && good.lines.lastIndexOf("PSU CH1 output OFF") > good.lines.findIndex((l) => /Making/.test(l)), "bench made safe after a pass");

const rail = await go("rail");
const failed = rail.run.results.find((r) => r.status === "fail");
ok(!rail.run.pass && !!failed && /1V8/.test(failed.name), `1V8 fault fails at the 1V8 rail (${failed?.name} ${failed?.value})`);

const cur = await go("current");
ok(!cur.run.pass && cur.run.results.at(-1)?.name === "Supply current", `short fails at supply current (${cur.run.results.at(-1)?.name} ${cur.run.results.at(-1)?.value})`);
ok(cur.lines.includes("PSU CH1 output OFF"), "and the supply is switched off");

const uart = await go("uart");
ok(!uart.run.pass && uart.run.results.at(-1)?.name === "Firmware boots", `silent firmware fails at boot (${uart.run.results.at(-1)?.name})`);

const ab = await go("none", 300);
ok(ab.run.aborted && !ab.run.pass && ab.lines.includes("PSU CH1 output OFF"), "abort stops the run and switches the supply off");

/* the interface board */
const st = defaultStation(fx);
const w = defaultWiring(fx, seq);
ok(w.TP10 === "ground" && w.TP7 === "power1" && w.TP1 === "measure", `roles guessed: TP10 ground, TP7 (5VA) on CH1, TP1 measured (${w.TP10}, ${w.TP7}, ${w.TP1})`);
const ib = buildInterface(fx, w, st, seq);
const j1 = ib.connectors.find((c) => c.ref === "J1")!;
ok(j1.pins.length === 20 && j1.pins[0].net === "VCOMAD" && j1.pins[1].net === "GND" && j1.pins[0].to === "DAQ channel 101 H", `J1: 2 × 10, pin 1 = 101 HI on VCOMAD, pin 2 = LO on GND (${j1.pins[0].to})`);
const j2 = ib.connectors.find((c) => c.ref === "J2")!;
ok(j2.pins[0].net === "5VA" && j2.pins[1].net === "GND" && j2.pins[2].kind === "nc", "J2: CH1+ on 5VA, CH1− on GND, CH2 unused");
const j3 = ib.connectors.find((c) => c.ref === "J3")!;
ok(j3.pins[2].kind === "nc" && /leave open/.test(j3.pins[2].to), "J3: the cable's VCC is left open");
ok(ib.checks.some((c) => /Only one ground probe/.test(c.text)), "warns about a single ground probe");
const nets = netlist(ib);
ok((nets.get("GND") ?? []).includes("P10") && (nets.get("GND") ?? []).includes("J2.2"), "netlist: GND joins P10 and J2.2");
ok(pinoutCsv(ib).split("\r\n").length > 30, "pinout CSV has every pin");
const noPower = buildInterface(fx, { ...w, TP7: "measure" }, st, seq);
ok(noPower.checks.some((c) => c.level === "error" && /turns on CH1/.test(c.text)), "error when the sequence powers CH1 and nothing is wired to it");
const numato = buildInterface(fx, w, { ...st, meter: { ...st.meter, link: "numato" } }, seq);
ok(numato.checks.some((c) => /TP8 \(12VA\).*33k over 10k/.test(c.text)), `divider suggested for 12VA on a 3.3 V ADC (${numato.checks.find((c) => /TP8/.test(c.text))?.text.slice(0, 80)})`);
const dupe = buildInterface(fx, w, { ...st, meter: { ...st.meter, map: { ...st.meter.map, TP2: "101" } } }, seq);
ok(dupe.checks.some((c) => c.level === "error" && /101/.test(c.text)), "error on a meter channel used twice");

/* KiCad netlist: parse it back and compare with the board */
type Sx = string | Sx[];
function parse(text: string): Sx {
  let i = 0;
  const ws = () => { while (/\s/.test(text[i])) i++; };
  const read = (): Sx => {
    ws();
    if (text[i] === "(") { i++; const out: Sx[] = []; for (;;) { ws(); if (text[i] === ")") { i++; return out; } if (i >= text.length) throw new Error("unbalanced"); out.push(read()); } }
    if (text[i] === '"') { let s = ""; i++; while (text[i] !== '"') { if (text[i] === "\\") i++; s += text[i++]; if (i >= text.length) throw new Error("open string"); } i++; return s; }
    let s = ""; while (i < text.length && !/[\s()]/.test(text[i])) s += text[i++]; return s;
  };
  const r = read(); ws();
  if (i !== text.length) throw new Error(`trailing text at ${i}`);
  return r;
}
const kids = (x: Sx, tag: string) => (Array.isArray(x) ? x.filter((c): c is Sx[] => Array.isArray(c) && c[0] === tag) : []);
const val = (x: Sx[], tag: string) => (kids(x, tag)[0]?.[1] as string) ?? "";
const net = kicadNetlist(ib, fx, new Date(0));
let tree: Sx = [];
try { tree = parse(net); ok(true, "KiCad netlist parses as one balanced S-expression"); } catch (e) { ok(false, `KiCad netlist parses (${(e as Error).message})`); }
const root = tree as Sx[];
ok(root[0] === "export" && kids(root, "version")[0]?.[1] === "E", "export, version E");
const comps = kids(kids(root, "components")[0] ?? [], "comp");
ok(comps.length === ib.pads.length + ib.connectors.length, `one footprint per pad and connector (${comps.length})`);
const j1c = comps.find((c) => val(c, "ref") === "J1")!;
ok(val(j1c, "footprint") === "Connector_IDC:IDC-Header_2x10_P2.54mm_Vertical", `J1 footprint ${val(j1c, "footprint")}`);
ok(new Set(comps.map((c) => val(c, "tstamps"))).size === comps.length, "every footprint has its own id");
ok(kicadNetlist(ib, fx, new Date(0)) === net, "the same board exports the same file");
const knets = kids(kids(root, "nets")[0] ?? [], "net");
const gnd = knets.find((n) => val(n, "name") === "GND")!;
const gndNodes = kids(gnd, "node").map((n) => `${val(n, "ref")}.${val(n, "pin")}`);
const mine = (nets.get("GND") ?? []).map((n) => (n.includes(".") ? n : `${n}.1`));
ok(gndNodes.length === mine.length && mine.every((n) => gndNodes.includes(n)), `GND has the same ${mine.length} nodes as the board`);
ok(knets.length === nets.size, `same number of nets (${knets.length})`);
const quoted = kicadNetlist({ ...ib, pads: [{ ...ib.pads[0], probe: 'TP"1', net: "A\\B" }] }, fx, new Date(0));
try { parse(quoted); ok(true, "quotes and backslashes in names are escaped"); } catch { ok(false, "quotes and backslashes in names are escaped"); }
const short = buildInterface(fx, { ...w, TP4: "power1" }, st, seq);
ok(short.checks.some((c) => c.level === "error" && /shorts them together/.test(c.text)), "error when one supply channel feeds two different nets");

process.exit(fails ? 1 : 0);
