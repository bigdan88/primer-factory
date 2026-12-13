/** Runs the default sequence on the simulated bench: a good board passes, each fault fails at
 *  the right step, Abort works, and the bench is always made safe. Run: npm run check:station -w apps/test-station */
import { readFileSync } from "fs";
import { readFixture, defaultSequence, defaultStation, nominal, PSU_PRESETS, type Fault } from "../src/model";
import { SimBench, simBench, realBench } from "../src/bench";
import { runSequence } from "../src/runner";
import { defaultWiring, buildInterface, netlist, pinoutCsv, kicadNetlist, dividers } from "../src/wiring";
import { KITS, applyKit, relayClashes } from "../src/kits";
import { CHECKS, runCheck, relaysInUse, loopVolts, acClashes, type Ctx } from "../src/bringup";
import { yieldOf, perDay, pareto, valueOf, spreadOf, histogram, measuredSteps } from "../src/history";
import type { Run, Result } from "../src/model";
import { checkSerial, maskRegex, nextOp, initialOp, explain, priorRuns, pinHash, pinOk, seqVersion, type Op } from "../src/operator";
import { STAGES, formatBuild, parseBuild, compareBuild, nextBuilds, checkProject, buildsOf, runProject, type Project } from "../src/projects";
import { setupFlow, nextStep, missingLinks, isAllSim, needsBridge } from "../src/workflow";
import { buildInterface } from "../src/wiring";
import { ROLES, choices, applyChoice, currentChoice, linkOf, guide, testCommands, judge, diagnose, shareEquipment, matchPorts, serialRoles, judgeAc, acGuide, acReal } from "../src/connect";
import { applyCal, fromPoints, dividerCal, calWarnings, describeCal, type Cal } from "../src/cal";

let fails = 0;
const ok = (c: boolean, what: string) => { console.log(`${c ? "ok  " : "FAIL"} ${what}`); if (!c) fails++; };

ok(nominal("3V3") === 3.3 && nominal("1V8") === 1.8 && nominal("12VA") === 12 && nominal("14V") === 14 && nominal("VCC_3V3") === 3.3, "rail voltages from net names");
ok(nominal("GND") === null && nominal("VCOMAD") === null && nominal("CVIN_ADC1") === null, "grounds and signals have no nominal");

const fx = readFixture(readFileSync("public/samples/elkpi-fixture.json", "utf8"));
const seq = defaultSequence(fx);
ok(seq.steps.filter((s) => s.kind === "measure").length === 9, `one measure step per non-ground probe (${seq.steps.filter((s) => s.kind === "measure").length})`);
ok(Object.keys(defaultStation(fx).meter.map).length === 9, "scanner channels for the nine non-ground probes");

const go = async (fault: Fault, abortAfter?: number, cal?: Record<string, Cal>) => {
  const lines: string[] = [];
  const bench = new SimBench(fx, fault, (l) => lines.push(l));
  const ac = new AbortController();
  if (abortAfter != null) setTimeout(() => ac.abort(), abortAfter);
  const run = await runSequence(seq, bench, "SN1", { log: (l) => lines.push(l), step() {}, prompt: async () => true, cal: (p) => cal?.[p] }, ac.signal);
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

/* calibration */
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;
const one = fromPoints([{ raw: 3.531, ref: 3.3 }], undefined, new Date(0));
ok(near(one.gain, 3.3 / 3.531) && one.offset === 0 && near(applyCal(3.531, one), 3.3), `1-point: gain ${one.gain.toFixed(4)}, 3.531 V reads 3.300 V`);
const two = fromPoints([{ raw: 3.40, ref: 3.3 }, { raw: 0.62, ref: 0.5 }], undefined, new Date(0));
ok(near(applyCal(0.62, two), 0.5) && near(applyCal(3.40, two), 3.3) && two.offset < 0, `2-point: both points land, offset ${two.offset.toFixed(4)} V (${describeCal(two)})`);
let threw = "";
try { fromPoints([{ raw: 1.00, ref: 1 }, { raw: 1.02, ref: 1.02 }], undefined); } catch (e) { threw = (e as Error).message; }
ok(/too close/.test(threw), "2 points too close together are refused");
threw = "";
try { fromPoints([{ raw: 0.002, ref: 3.3 }], undefined); } catch (e) { threw = (e as Error).message; }
ok(/too close to 0/.test(threw), "a 1-point calibration from a dead channel is refused");
const div = dividerCal(33000, 10000, "33k over 10k");
ok(near(div.gain, 4.3) && near(applyCal(12 / 4.3, div), 12), "divider 33k/10k: ×4.3, 2.791 V at the ADC reads 12 V");
const onDiv = fromPoints([{ raw: 2.75, ref: 12.0 }], div, new Date(0));
ok(near(onDiv.nominal ?? 0, 4.3) && calWarnings("TP8", onDiv).length === 0, `calibrating a divider channel keeps its expected ratio (×${onDiv.gain.toFixed(4)}, no warning)`);
ok(calWarnings("TP4", { gain: 1.3, offset: 0 }).some((w) => /30 %/.test(w)), "warns when gain is far from the expected ratio");

const numSt = { ...st, meter: { ...st.meter, link: "numato" as const } };
const ds = dividers(fx, w, numSt);
ok(ds.length === 5 && ds.some((d) => d.probe === "TP8" && d.rt === 33000), `dividers for the 5 rails over 3 V on the ADC (${ds.map((d) => d.probe).join(", ")})`);
const scaled = { ...numSt, meter: { ...numSt.meter, cal: Object.fromEntries(ds.map((d) => [d.probe, dividerCal(d.rt, d.rb, d.label)])) } };
ok(!buildInterface(fx, w, scaled, seq).checks.some((c) => /over the ADC/.test(c.text)), "the divider warnings go once the channels are scaled");

const gain = await go("gain");
const g = gain.run.results.find((r) => r.status === "fail");
ok(!gain.run.pass && !!g && /3V3A/.test(g.name), `uncalibrated channel fails 3V3A (${g?.name} ${g?.value})`);
const tp4 = defaultSequence(fx).steps.find((s) => s.kind === "measure" && /3V3A/.test(s.name))!.probe!;
const sim = new SimBench(fx, "gain", () => {});
await sim.psuSet(1, 5, 0.5); await sim.psuOut(1, true);
const rawTp4 = await sim.measure(tp4);
const fixed = await go("gain", undefined, { [tp4]: fromPoints([{ raw: rawTp4, ref: 3.3 }], undefined) });
const fr = fixed.run.results.find((r) => /3V3A/.test(r.name))!;
ok(fixed.run.pass && /raw .* cal ×0\.9/.test(fr.note ?? ""), `after a 1-point calibration it passes, and the result notes the raw reading and cal (${fr.value}; ${fr.note})`);

/* hardware kits */
const lab = applyKit(KITS.find((k) => k.id === "lab")!, st, fx);
ok(lab.psu.link === "lan" && lab.psu.preset === "keysight" && lab.meter.link === "scanner" && lab.meter.map.TP1 === "101" && lab.relay.link === "numato" && lab.uart.link === "serial", "lab kit: Keysight on LAN, DAQ scanner 101…, Numato relays, serial UART");
const bk = applyKit(KITS.find((k) => k.id === "bench")!, { ...st, mains: { ...st.mains, link: "relay", relay: 7 } }, fx);
ok(bk.meter.link === "dmm-mux" && bk.meter.map.TP1 === "0" && bk.mains.relay === 15 && relayClashes(bk, seq).length === 0, "bench kit: DMM on mux relays 0–8, mains contactor moved off them to 15");
ok(relayClashes({ ...bk, mains: { ...bk.mains, relay: 3 } }, seq).some((t) => /Relay 3 .*mux .*contactor/.test(t)), "a contactor on a mux relay is flagged");
ok(relayClashes({ ...st, wiring: { TP2: "relay4" } }, { ...seq, steps: [...seq.steps, { id: "x", kind: "relay", name: "Press", ch: 4, on: true }] }).length === 0, "a relay step pressing a probe's relay role isn't a clash");
const usb = applyKit(KITS.find((k) => k.id === "usb")!, st, fx);
ok(usb.psu.link === "serial" && usb.meter.link === "numato" && !KITS.find((k) => k.id === "usb")!.bridge && Object.keys(usb.meter.cal ?? {}).length === 0, "usb kit: supply on RS-232, Numato ADC, no bridge, calibration cleared");
ok(PSU_PRESETS.siglent.gap === 100 && applyKit(KITS[0], { ...st, psu: { ...st.psu, preset: "siglent", gap: 100 } }, fx).psu.gap === 0, "Siglent preset waits 100 ms between commands; switching preset resets the gap");

/* bring-up, on the simulator */
const bring = async (station: typeof st, fault: Fault, answers = true) => {
  const bench = new SimBench(fx, fault, () => {});
  const c: Ctx = {
    bench, st: station, fx, seq, log: () => {}, probe: "TP4", ask: async () => answers,
    hands: { lid: (o) => { bench.lidOpen = o; }, loopback: (on) => { bench.loopback = on; }, loopProbe: (pr) => { bench.loopProbe = pr; } },
  };
  const out: Record<string, Awaited<ReturnType<typeof runCheck>>> = {};
  for (const ch of CHECKS) out[ch.id] = await runCheck(ch, c);
  return { out, bench };
};
const bu = await bring(st, "none");
ok(Object.values(bu.out).every((r) => r.status === "pass" || (r.id === "setup" && r.status === "warn") || ((r.id === "relays" || r.id === "ac-zero") && r.status === "skip")), `every check passes on a good sim bench (${Object.values(bu.out).map((r) => `${r.id}:${r.status}`).join(" ")})`);
ok(/still on sim/.test(bu.out.setup.detail) && bu.out.relays.status === "skip", "setup warns that parts are on sim; no relays to click");
ok(!!bu.out["meter-loop"].cal && Math.abs(bu.out["meter-loop"].cal!.cal.gain - 1) < 0.02, `loopback gain ≈ 1 (${bu.out["meter-loop"].detail})`);
const buGain = await bring(st, "gain");
ok(buGain.out["meter-loop"].status === "warn" && Math.abs(buGain.out["meter-loop"].cal!.cal.gain - 1 / 1.07) < 0.01, `loopback finds the 7 % gain error and offers a calibration (${buGain.out["meter-loop"].detail.slice(0, 70)})`);
const buNo = await bring(st, "none", false);
ok(["psu-out", "meter-loop", "lid", "uart-loop"].every((id) => buNo.out[id].status === "skip"), "answering No skips the checks that need wiring or hands");
ok(!bu.bench.loopback && bu.bench.loopProbe === "" && !bu.bench.lidOpen, "loopback jumper, loopback probe and lid are reset after the checks");
ok(relaysInUse(bk, seq).length === 10 && relaysInUse(bk, seq).some((r) => r.n === 15 && /contactor/.test(r.what)), "relay check covers the 9 mux relays and the contactor coil");
ok(loopVolts(usb, "TP4")[1] < 3.3 && loopVolts({ ...usb, meter: { ...usb.meter, cal: { TP8: dividerCal(33000, 10000, "") } } }, "TP8")[1] <= 12, "loopback stays under 3.3 V on a bare ADC input and under 12 V behind a divider");
const badSetup = await runCheck(CHECKS[0], { bench: new SimBench(fx, "none", () => {}), st: bk, fx, seq: { ...seq, steps: [...seq.steps, { id: "y", kind: "relay", name: "Click", ch: 2, on: true }] }, log: () => {}, probe: "TP4", ask: async () => true });
ok(badSetup.status === "fail" && /Relay 2/.test(badSetup.detail), `setup fails on a relay clash (${badSetup.detail.slice(0, 60)})`);

/* history statistics */
const mk = (serial: string, started: string, pass: boolean, extra: Partial<Run> = {}, results: Result[] = []): Run =>
  ({ serial, started, seconds: 10, pass, aborted: false, results, id: `${serial}-${started}`, ...extra });
const railR = (v: number, status: Result["status"] = "pass"): Result => ({ id: "r", name: "3V3 rail", kind: "measure", status, ms: 40, value: `${v.toFixed(3)} V`, num: v, lo: 3.135, hi: 3.465, unit: "V" });
const hist: Run[] = [
  mk("A", "2026-12-01T10:00:00Z", true),
  mk("B", "2026-12-01T10:05:00Z", false, {}, [railR(3.0, "fail")]), mk("B", "2026-12-03T09:00:00Z", true),
  mk("C", "2026-12-03T09:10:00Z", false, {}, [railR(3.6, "fail")]), mk("C", "2026-12-03T09:20:00Z", false, {}, [{ id: "u", name: "Firmware boots", kind: "uart", status: "fail", ms: 2000 }]),
  mk("D", "2026-12-03T09:30:00Z", false, { aborted: true }),
  mk("", "2026-12-03T09:40:00Z", true),
];
const yy = yieldOf(hist);
ok(yy.runs === 7 && yy.aborted === 1 && yy.boards === 4 && yy.firstPass === 2 && yy.final === 3 && yy.retests === 2, `yield: 4 boards, first-pass 2, final 3, 2 retests, 1 aborted (${JSON.stringify(yy)})`);
const pd = perDay(hist);
ok(pd.length === 3 && pd[1].pass === 0 && pd[1].fail === 0 && pd[0].pass === 1 && pd[0].fail === 1, `per day: the empty day between is filled in (${pd.map((d) => `${d.day} ${d.pass}/${d.fail}`).join(", ")})`);
const pa = pareto(hist);
ok(pa[0].step === "3V3 rail" && pa[0].count === 2 && pa[1].step === "Firmware boots" && pa.reduce((a, r) => a + r.count, 0) === 3, "Pareto: first failing step per failed run, aborted runs left out");
ok(valueOf({ id: "", name: "", kind: "current", status: "pass", ms: 0, value: "118.0 mA" })! - 0.118 < 1e-12, "older runs' text values are parsed (118.0 mA → 0.118 A)");
const vals = [3.28, 3.30, 3.30, 3.32];
const sp = spreadOf(vals.map((v, i) => mk(`S${i}`, `2026-12-0${i + 1}T00:00:00Z`, true, {}, [railR(v)])), "3V3 rail")!;
const sd = Math.sqrt(((0.02 ** 2) * 2) / 3);
ok(Math.abs(sp.mean - 3.3) < 1e-9 && Math.abs(sp.sd - sd) < 1e-9 && Math.abs((sp.cpk ?? 0) - 0.165 / (3 * sd)) < 1e-6, `spread: mean 3.300, sd ${sp.sd.toFixed(4)}, Cpk ${sp.cpk?.toFixed(2)}`);
const hh = histogram([1, 2, 2, 3, 10], 0, 12);
ok(hh.counts.reduce((a, c) => a + c.n, 0) === 5 && hh.from <= 0 && hh.to >= 12, "histogram: every value in a bin, the range covers the limits");
ok(measuredSteps([good.run]).length === 10, `measured steps from a real run: supply current and 9 probes (${measuredSteps([good.run]).length})`);
ok(typeof good.run.results.find((r) => r.kind === "current")?.num === "number" && good.run.results.find((r) => /3V3A/.test(r.name))?.hi === 3.465, "runs store each reading as a number with its limits");

/* operator mode */
ok(maskRegex("EP-######").test("EP-000123") && !maskRegex("EP-######").test("EP-00012") && !maskRegex("EP-######").test("XEP-000123"), "serial mask: # is a digit, the whole label must match");
ok(maskRegex("@@*.#").test("ab-.1") && !maskRegex("@@*.#").test("ab-x1"), "serial mask: @ letter, * anything, other characters literal (a dot is a dot)");
ok(checkSerial("", "") != null && checkSerial("EP 1", "") != null && checkSerial("anything", "") === null && /doesn't look like/.test(checkSerial("123", "EP-###") ?? ""), "serial check: blank, spaces and wrong labels are refused, with a reason");
const fire = (o: Op, ...evs: Parameters<typeof nextOp>[1][]) => { const starts: number[] = []; evs.forEach((e, i) => { const r = nextOp(o, e); o = r.op; if (r.start) { starts.push(i); o = nextOp(o, { type: "start" }).op; } }); return { o, starts }; };
const scan = (serial: string, autoStart = true) => ({ type: "scan" as const, serial, mask: "EP-###", autoStart });
let f1 = fire(initialOp(), { type: "lid", closed: false }, scan("EP-001"), { type: "lid", closed: true });
ok(f1.starts.join() === "2" && f1.o.phase === "running", "auto-start: lid open, scan, lid shut → one run starts as it shuts");
f1 = fire(f1.o, { type: "done" }, scan("EP-002"), { type: "lid", closed: true });
ok(f1.starts.length === 0 && f1.o.phase === "armed", "after a run, scanning with the lid still shut doesn't start: the board can't have been swapped");
f1 = fire(f1.o, { type: "lid", closed: false }, { type: "lid", closed: true });
ok(f1.starts.join() === "1", "…open and shut the lid and it starts");
f1 = fire(initialOp(), { type: "lid", closed: false }, { type: "lid", closed: true }, scan("EP-003"));
ok(f1.starts.join() === "2", "auto-start: board loaded and lid shut first, then the scan starts it");
f1 = fire(initialOp(), scan("XX"), { type: "lid", closed: false }, { type: "lid", closed: true });
ok(f1.starts.length === 0 && f1.o.phase === "scan" && !!f1.o.error, "a wrong label never arms the station");
f1 = fire(initialOp(), scan("EP-004", false));
ok(f1.starts.join() === "0", "without auto-start the scan itself starts the run");
f1 = fire(initialOp(), { type: "lid", closed: false }, scan("EP-005"), { type: "cancel" }, { type: "lid", closed: true });
ok(f1.starts.length === 0 && f1.o.phase === "scan", "cancel disarms: shutting the lid afterwards does nothing");
const failRun = (r: Partial<Result>, extra: Partial<Run> = {}): Run => ({ serial: "x", started: "", seconds: 1, pass: false, aborted: false, results: [{ id: "a", name: "1V8 rail", kind: "measure", status: "fail", ms: 1, ...r }], ...extra });
ok(/too low/.test(explain(failRun({ num: 1.5, lo: 1.71, hi: 1.89, unit: "V" }), seq.steps)!.detail) && /between 1.71 V and 1.89 V/.test(explain(failRun({ num: 1.5, lo: 1.71, hi: 1.89, unit: "V" }), seq.steps)!.detail), "plain words: a low rail says too low and the allowed range");
ok(/too high/.test(explain(failRun({ name: "Supply current", kind: "current", num: 0.52, hi: 0.4, lo: 0.02, unit: "A" }), seq.steps)!.detail) && /520 mA/.test(explain(failRun({ kind: "current", num: 0.52, hi: 0.4, lo: 0.02, unit: "A" }), seq.steps)!.detail), "plain words: current in mA, too high");
ok(explain(failRun({ status: "error", note: "PSU timed out" }), seq.steps)!.who === "station", "an instrument error is blamed on the station, not the board");
ok(explain(failRun({}, { aborted: true }), seq.steps)!.who === "operator" && explain({ ...failRun({}), pass: true }, seq.steps) === null, "aborted runs say test again; passes need no explanation");
const uartStep = seq.steps.find((s) => s.send === "VER?")!;
ok(/didn't answer "VER\?"/.test(explain(failRun({ id: uartStep.id, kind: "uart", name: uartStep.name }), seq.steps)!.detail), "plain words: a silent UART names the command it sent");
const pr = priorRuns([mk("EP-1", "b", false), mk("EP-1", "a", true), mk("EP-1", "c", false, { aborted: true }), mk("EP-2", "a", true)], "EP-1");
ok(pr.count === 2 && pr.last?.started === "b", "retest count ignores aborted runs and other boards");
ok(pinOk("1234") && pinOk("12345678") && !pinOk("123") && !pinOk("12a4"), "PIN: 4–8 digits");
ok((await pinHash("1234")) === (await pinHash("1234")) && (await pinHash("1234")) !== (await pinHash("1235")) && (await pinHash("1234")).length === 64, "PIN is stored as a SHA-256 hash");
const v0 = seqVersion(seq), seq2 = JSON.parse(JSON.stringify(seq));
seq2.steps.forEach((s: { id: string }, i: number) => { s.id = `other${i}`; });
ok(seqVersion(seq2) === v0 && /^[0-9a-f]{6}$/.test(v0), `sequence version ignores step ids (${v0})`);
seq2.steps.find((s: { kind: string }) => s.kind === "measure").max += 0.01;
ok(seqVersion(seq2) !== v0, "…and changes when a limit changes");

/* projects and builds */
ok(STAGES.join(" ") === "PB FOT EB PP MB MP", "build stages in order: PB, FOT, EB, PP, MB, MP");
ok(formatBuild({ stage: "PB", n: 2 }) === "PB2" && formatBuild({ stage: "FOT" }) === "FOT", "builds print as PB2, FOT");
ok(JSON.stringify(parseBuild("pb 3")) === '{"stage":"PB","n":3}' && parseBuild("EB-1")?.n === 1 && parseBuild("MP")?.stage === "MP" && parseBuild("PB0") === null && parseBuild("DVT") === null, "builds parse (pb 3, EB-1, MP) and nonsense doesn't");
const order = ["MP", "PB10", "FOT", "PB2", "EB2", "EB", "PP", "MB", "PB1"].sort(compareBuild);
ok(order.join(" ") === "PB1 PB2 PB10 FOT EB EB2 PP MB MP", `builds sort by stage then number (${order.join(" ")})`);
ok(nextBuilds({ stage: "PB", n: 2 }).map(formatBuild).join() === "PB3,FOT" && nextBuilds({ stage: "FOT" }).map(formatBuild).join() === "EB" && nextBuilds({ stage: "MP" }).length === 0, "next build: PB2 → PB3 or FOT, FOT → EB, nothing after MP");
const fake = (id: string, name: string): Project => ({ id, name, build: { stage: "PB", n: 1 }, version: "A", fixture: fx, created: "" });
const plist = [fake("a", "Blender"), fake("b", "Kettle")];
ok(checkProject({ id: "", name: " ", build: { stage: "PB", n: 1 }, version: "" }, plist) != null && /already/.test(checkProject({ id: "", name: "kettle", build: { stage: "PB", n: 1 }, version: "" }, plist) ?? ""), "projects need a name, unique ignoring case");
ok(checkProject({ id: "b", name: "Kettle", build: { stage: "PB", n: 2 }, version: "B" }, plist) === null, "a project can keep its own name when edited");
ok(/numbered/.test(checkProject({ id: "", name: "New", build: { stage: "PB" }, version: "" }, plist) ?? "") && checkProject({ id: "", name: "New", build: { stage: "FOT" }, version: "" }, plist) === null, "PB builds need a number, FOT doesn't");
const pr2: Run[] = [mk("1", "a", true, { build: "FOT", version: "B" }), mk("2", "b", true, { build: "PB2", version: "A" }), mk("3", "c", false, { build: "PB2", version: "A2" }), mk("4", "d", true)];
const bo = buildsOf(pr2);
ok(bo.map((b) => b.build).join() === "PB2,FOT," && bo[0].versions.join() === "A,A2" && bo[0].runs === 2, `builds seen, in order (runs with no build last), with their versions (${bo.map((b) => `${b.build || "none"}:${b.versions}`).join(" ")})`);
ok(runProject(mk("x", "a", true, { board: "ElkPi.PcbDoc" })) === "ElkPi.PcbDoc" && runProject(mk("x", "a", true, { board: "ElkPi.PcbDoc", project: "p-1" })) === "p-1", "runs from before projects belong to the project named after their board");

/* the setup workflow */
const proj = fake("p", "Elk");
const simSt = defaultStation(fx);
const wchecks = buildInterface(fx, defaultWiring(fx, seq), simSt, seq).checks;
const none = { psu: false, meter: false, relay: false, uart: false };
const flowOf = (o: Partial<Parameters<typeof setupFlow>[0]>) => setupFlow({ project: proj, seq, st: simSt, wiring: wchecks, bringup: {}, connected: none, ...o });
const f0 = flowOf({});
ok(f0.map((f) => f.view).join() === "project,sequence,wiring,bench,bringup,run", "setup steps in page order");
ok(f0.find((f) => f.view === "bench")!.state === "demo" && f0.find((f) => f.view === "bringup")!.state === "demo" && f0.find((f) => f.view === "run")!.state === "done", `simulated bench: bench and bring-up are 'simulated', Run is ready (${f0.map((f) => `${f.view}:${f.state}`).join(" ")})`);
const g1 = flowOf({ project: { ...proj, version: "" } });
ok(g1[0].state === "todo" && g1[5].state === "todo" && nextStep(g1).view === "project", "no board version: Project is to do, Run waits, and it's the next step");
const usbSt = { ...simSt, relay: { ...simSt.relay, link: "numato" as const }, uart: { ...simSt.uart, link: "serial" as const } };
ok(missingLinks(usbSt, none).join() === "the relay board,the board's UART cable" && missingLinks(usbSt, { ...none, relay: true, uart: true }).length === 0, "missing serial devices are named, and clear once connected");
const f2 = flowOf({ st: usbSt });
ok(f2[3].state === "todo" && /Connect the relay board and 1 more/.test(f2[3].detail) && f2[4].state === "todo", `real parts not connected: Bench to do (${f2[3].detail}), bring-up not run`);
ok(flowOf({ st: usbSt, connected: { ...none, relay: true, uart: true } })[3].state === "warn", "connected but the supply and meter still simulated: Bench warns");
const failedBU = { "psu-idn": { id: "psu-idn", at: "", status: "fail" as const, detail: "" } };
ok(flowOf({ st: usbSt, connected: { ...none, relay: true, uart: true }, bringup: failedBU })[4].state === "warn", "a failed bring-up check makes Bring-up warn");
const noLimits = { ...seq, steps: seq.steps.filter((x) => x.kind !== "uart").map((x) => ({ ...x, min: undefined, max: undefined })) };
const f3 = flowOf({ seq: noLimits });
ok(f3[1].state === "warn" && f3[5].state === "done", "a sequence that can't fail warns, but doesn't block running");

/* ---------- connection wizard (connect.ts) ---------- */
{
  const base = defaultStation(fx);
  // every choice round-trips: picking it makes it the current choice
  const trips = ROLES.flatMap((r) => choices(r).map((c) => [r, c.id, currentChoice(applyChoice(base, r, c.id, fx), r)] as const));
  ok(trips.every(([, id, got]) => id === got), `every wizard choice round-trips (${trips.filter(([, id, got]) => id !== got).map(([r, id]) => `${r}:${id}`).join(", ") || "all"})`);
  ok(choices("psu").filter((c) => c.link === "serial").every((c) => c.id.startsWith("rigol")), "RS-232 offered only for the supply family that has it");
  const rig = applyChoice({ ...base, psu: { ...base.psu, host: "192.168.1.77" } }, "psu", "rigol:lan", fx);
  ok(rig.psu.link === "lan" && rig.psu.port === 5555 && rig.psu.host === "192.168.1.77" && /APPL/.test(rig.psu.set), "picking the Rigol on LAN sets port 5555 and its commands, keeps the typed address");
  const sig = applyChoice(base, "psu", "siglent:lan", fx);
  ok(sig.psu.port === 5025 && (sig.psu.gap ?? 0) >= 100, "Siglent: port 5025 and a gap between commands");
  const num = applyChoice(base, "meter", "numato", fx);
  ok(num.meter.link === "numato" && Object.values(num.meter.map).every((v) => /^\d$/.test(v)) && Object.keys(num.meter.map).length === 9, "switching the meter to the Numato renumbers the probes 0–8");
  ok(guide(rig, "psu").fields.join() === "host,port" && guide(rig, "psu").steps.some((t) => /npm run bridge/.test(t)), "LAN guide asks for the address and port, and says how to start the bridge");
  ok(guide(applyChoice(base, "psu", "rigol:serial", fx), "psu").steps.some((t) => /null-modem/.test(t)), "RS-232 guide mentions the cable type");
  ok(guide(base, "psu").fields.length === 0, "a simulated instrument asks for nothing");
  // the tests must only ask: no output, set, relay or mains command
  const cmds = ROLES.flatMap((r) => testCommands(applyChoice(applyChoice(base, "relay", "numato", fx), r, choices(r)[0].id, fx), r).map((c) => c.cmd));
  ok(cmds.length > 0 && cmds.every((c) => /\?|^ver$|^gpio read/i.test(c)) && !cmds.some((c) => /OUTP|APPL|relay on|VOLT \d/i.test(c)), `connection tests are read-only (${cmds.join(" | ")})`);
  ok(testCommands(rig, "psu")[1].cmd === ":MEAS:VOLT? CH1", "the supply test reads CH1 with the model's own query");
  // judging replies
  ok(judge(rig, "psu", ["RIGOL TECHNOLOGIES,DP832,DP8C1,00.01.16", "0.002"]).status === "pass", "a Rigol answering *IDN? and a voltage passes");
  ok(judge(rig, "psu", ["Siglent Technologies,SPD3303X,SPD3X,1.01", "0.0"]).status === "warn", "the wrong family warns: the link works, the commands don't fit");
  ok(judge(rig, "psu", ["", ""]).status === "fail", "silence fails");
  ok(/baud/.test(judge(rig, "psu", ["\u0000ÿþ", ""]).hints[0]), "garbled replies point at the baud rate");
  ok(judge(rig, "psu", ["RIGOL TECHNOLOGIES,DP832", "ERR"]).status === "warn", "a supply that answers but not with a number warns about the measure command");
  const relay = applyChoice(base, "relay", "numato", fx);
  ok(/shut/.test(judge(relay, "relay", ["00000008", "1"]).detail) && judge(relay, "relay", ["00000008", "x"]).status === "warn", "relay board: reads the lid, warns on a bad GPIO reply");
  // diagnosing errors
  ok(/npm run bridge/.test(diagnose(rig, "psu", "Can't reach the bridge at http://localhost:8765. Start it...")[0]), "bridge down: says how to start it");
  ok(/5555/.test(diagnose(rig, "psu", "connect ECONNREFUSED 192.168.1.77:5555").join(" ")), "connection refused: names the usual ports");
  ok(/192\.168\.1\.77/.test(diagnose(rig, "psu", "no answer from 192.168.1.77:5555")[0]), "no answer: checks the address first");
  ok(/baud/.test(diagnose(applyChoice(base, "psu", "rigol:serial", fx), "psu", "timeout")[0]), "serial timeout: checks the baud first");
  ok(/private|local network/.test(diagnose(rig, "psu", "host 8.8.8.8 isn't a private address; add it with --hosts")[0]), "public address: explains the bridge only talks to the local network");
  // the simulator answers the same commands, so the wizard's flow is tested end to end
  const sim = new SimBench(fx, "none", () => {});
  const replies: string[] = [];
  for (const c of testCommands(rig, "psu")) replies.push(await sim.raw("psu", c.cmd));
  ok(judge(rig, "psu", replies).status === "pass", `the simulator passes the supply test (${replies.join(" / ")})`);
  // one station, many projects
  const other = { ...defaultStation(fx), meter: { ...defaultStation(fx).meter, map: { TP1: "120" } } };
  const shared = shareEquipment(rig, other, fx);
  ok(shared.psu.host === "192.168.1.77" && shared.psu.port === 5555 && shared.meter.map.TP1 === "120", "sharing copies the supply's address, keeps the other project's probe wiring");
  ok(shareEquipment(num, other, fx).meter.map.TP1 !== "120", "sharing a different kind of meter renumbers the other project's channels");
  // reconnecting serial ports
  const ftdi = { usbVendorId: 0x0403, usbProductId: 0x6001 }, numato = { usbVendorId: 0x2a19, usbProductId: 0x0c05 };
  ok(JSON.stringify(matchPorts(["relay", "uart"], { relay: numato, uart: ftdi }, [ftdi, numato])) === '{"relay":1,"uart":0}', "ports reconnect to their roles by USB id");
  ok(Object.keys(matchPorts(["psu", "uart"], { psu: ftdi, uart: ftdi }, [ftdi, ftdi])).length === 0, "two identical adapters wait for a click instead of guessing");
  ok(serialRoles(applyChoice(relay, "uart", "serial", fx)).join() === "relay,uart", "the roles on serial links");
  // the setup checklist hears about a failed test
  const fl = flowOf({ st: usbSt, connected: { ...none, relay: true, uart: true }, conn: { relay: { status: "fail" } } });
  ok(fl[3].state === "warn" && /relay board isn't talking/.test(fl[3].detail), `a failed connection test makes Bench warn (${fl[3].detail})`);
}

/* ---------- AC mains: current clamp and voltage detection ---------- */
{
  const base = defaultStation(fx);
  const acSt = { ...base, mains: { ...base.mains, link: "sim" as const }, ac: { clamp: { ...base.ac.clamp, link: "sim" as const }, sense: { ...base.ac.sense, link: "sim" as const } } };
  const mainsSeq = { name: "mains", board: fx.board, stopOnFail: true, steps: [
    { id: "a", kind: "interlock" as const, name: "Lid closed" },
    { id: "b", kind: "mains" as const, name: "AC on", on: true },
    { id: "c", kind: "acVolts" as const, name: "Mains live", on: true, min: 207, max: 253 },
    { id: "d", kind: "acCurrent" as const, name: "Mains current", min: 0.02, max: 0.2 },
    { id: "e", kind: "mains" as const, name: "AC off", on: false },
    { id: "f", kind: "acVolts" as const, name: "Mains dead", on: false },
  ] };
  const hooks = (lines: string[]) => ({ log: (l: string) => lines.push(l), step() {}, prompt: async () => true });
  const runOn = async (st: typeof acSt, fault: Fault = "none", bench?: ReturnType<typeof simBench>) => {
    const lines: string[] = [];
    const b = bench ?? simBench({ ...st, fault }, fx, (l) => lines.push(l));
    return { run: await runSequence(mainsSeq, b, "AC1", hooks(lines), new AbortController().signal), lines, bench: b };
  };
  ok(isAllSim(acSt) && !isAllSim({ ...acSt, ac: { ...acSt.ac, sense: { ...acSt.ac.sense, link: "gpio" } } }), "mains on sim counts as all-simulated; a real detector doesn't");
  ok(needsBridge({ ...base, meter: { ...base.meter, link: "scanner" }, ac: { ...base.ac, clamp: { ...base.ac.clamp, link: "daq" } } }) && needsBridge({ ...base, ac: { ...base.ac, sense: { ...base.ac.sense, link: "lan" } } }), "a clamp on the DAQ or a LAN mains meter needs the bridge");

  const g = await runOn(acSt);
  const val = (id: string) => g.run.results.find((r) => r.id === id);
  ok(g.run.pass, `mains sequence passes on a good board (${g.run.results.map((r) => `${r.name}: ${r.status} ${r.value ?? ""}`).join("; ")})`);
  ok(/reads live/.test(val("b")?.value ?? "") && /reads dead/.test(val("e")?.value ?? ""), "switching AC is read back: live after on, dead after off");
  ok(Math.abs((val("c")?.num ?? 0) - 230) < 5 && val("c")?.unit === "V", `mains voltage in V rms (${val("c")?.value})`);
  ok(Math.abs((val("d")?.num ?? 0) - 14 / 230) < 0.005 && /rms/.test(val("d")?.value ?? ""), `mains current from the clamp (${val("d")?.value})`);

  const w = await runOn(acSt, "welded");
  ok(!w.run.pass && w.run.results.find((r) => r.id === "e")?.status === "error" && /welded/.test(w.run.results.find((r) => r.id === "e")?.note ?? ""), "a welded contactor: AC off reads live and stops the run");
  ok(w.run.results.some((r) => r.id === "ac-dead" && r.status === "error") && w.lines.some((l) => /DANGER/.test(l)), "after the run, mains still live is recorded and logged as a danger");
  ok(explain(w.run, mainsSeq.steps)?.who === "station", "the operator is told it's a station problem, not the board");

  const lidOpen = simBench(acSt, fx, () => {}); lidOpen.lidOpen = true;
  const lo = await runOn(acSt, "none", lidOpen);
  ok(!lo.run.pass && lo.run.results.length === 1 && !(await lidOpen.acSense())?.live, "lid open: the run stops and mains never comes on");

  const noClamp = { ...acSt, ac: { ...acSt.ac, clamp: { ...acSt.ac.clamp, link: "none" as const } } };
  const nc = await runOn(noClamp);
  ok(nc.run.results.find((r) => r.id === "d")?.status === "error" && /No current clamp/.test(nc.run.results.find((r) => r.id === "d")?.note ?? ""), "a mains current step with no clamp is a station error");
  const noSense = { ...acSt, ac: { ...acSt.ac, sense: { ...acSt.ac.sense, link: "none" as const } } };
  const ns = await runOn(noSense);
  ok(/Nothing senses mains/.test(ns.run.results.find((r) => r.id === "c")?.note ?? "") && !/reads/.test(ns.run.results.find((r) => r.id === "b")?.value ?? "x"), "no detection: the mains voltage step says so; AC on isn't read back");
  const hot = { ...acSt, mains: { ...acSt.mains, volts: 120 } };
  const h = await runOn(hot);
  ok(h.run.results.find((r) => r.id === "c")?.status === "fail" && /too low/.test(explain(h.run, mainsSeq.steps)?.detail ?? ""), "120 V mains against 230 V limits fails, explained as too low");

  // the real bench with the mains side on sim needs no instruments
  const rb = realBench(acSt, fx, {}, () => {});
  const r = await runOn(acSt, "none", rb as ReturnType<typeof simBench>);
  ok(r.run.pass, "the real bench with the mains side simulated runs the mains sequence");
  ok(Math.abs(await rb.acAmps()) < 0.01, "after the run the clamp reads about zero");

  // the wizard and bring-up
  ok(judgeAc(acSt, { amps: 0.001, sense: { live: false, volts: 0.4 } }).status === "pass", "wizard: dead and about 0 A passes");
  ok(judgeAc(acSt, { amps: 0.001, sense: { live: true, volts: 231 } }).status === "warn", "wizard: live with nothing switched on warns");
  ok(judgeAc(acSt, { amps: 0.3, sense: { live: false } }).status === "warn" && /zero the clamp/.test(judgeAc(acSt, { amps: 0.3, sense: { live: false } }).hints.join(" ")), "wizard: a clamp reading with AC off says to zero it");
  ok(acGuide({ ...acSt, ac: { ...acSt.ac, clamp: { ...acSt.ac.clamp, link: "daq" } } }).some((t) => /live conductor only/.test(t)), "wizard: says to clamp one conductor");
  ok(!acReal(acSt) && acReal({ ...acSt, mains: { ...acSt.mains, link: "relay" } }), "the wizard counts the mains side as real only when something is");
  const daqSt = { ...acSt, meter: { ...acSt.meter, link: "scanner" as const }, ac: { clamp: { ...acSt.ac.clamp, link: "daq" as const, chan: acSt.meter.map[Object.keys(acSt.meter.map)[0]] }, sense: { ...acSt.ac.sense, link: "gpio" as const, gpio: acSt.relay.interlock } } };
  const clashes = acClashes(daqSt);
  ok(clashes.some((t) => /both the clamp and probe/.test(t)) && clashes.some((t) => /both the lid switch/.test(t)), `clashes: the clamp on a probe's channel, detection on the lid input (${clashes.length})`);
  const zero = CHECKS.find((c) => c.id === "ac-zero")!;
  const ctx = (bench: ReturnType<typeof simBench>): Ctx => ({ bench, st: acSt, fx, seq: mainsSeq, ask: async () => true, log: () => {}, probe: "" });
  ok((await runCheck(zero, ctx(simBench(acSt, fx, () => {})))).status === "pass", "bring-up: with AC off, dead and about 0 A");
  const stuck = simBench({ ...acSt, fault: "welded" }, fx, () => {}); await stuck.mains(true);
  const zs = await runCheck(zero, ctx(stuck));
  ok(zs.status === "fail" && /LIVE/.test(zs.detail), "bring-up: mains live with AC off fails with a warning");
  ok(zero.skip(base, mainsSeq) != null, "bring-up: skipped with no clamp or detection");
  ok(JSON.stringify(shareEquipment(daqSt, base, fx).ac) === JSON.stringify(daqSt.ac), "the clamp and detection settings are shared with every project");
}

process.exit(fails ? 1 : 0);
