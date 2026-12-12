/** Runs the default sequence on the simulated bench: a good board passes, each fault fails at
 *  the right step, Abort works, and the bench is always made safe. Run: npm run check:station -w apps/test-station */
import { readFileSync } from "fs";
import { readFixture, defaultSequence, defaultStation, nominal, type Fault } from "../src/model";
import { SimBench } from "../src/bench";
import { runSequence } from "../src/runner";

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

process.exit(fails ? 1 : 0);
