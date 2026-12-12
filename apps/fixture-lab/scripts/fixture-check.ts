/** Checks the fixture generator against the Elk Pi sample. Run: npm run check:fixture -w apps/fixture-lab */
import { readFileSync } from "fs";
import { readPcbDoc } from "../../board-lab/src/altium";
import { buildFixture, detect, bestSide, offset, inside, DEFAULTS, type Settings } from "../src/fixture";
import { plateDxf, probeCsv } from "../src/export";

let fails = 0;
const ok = (cond: boolean, what: string) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) fails++; };

const pcb = readPcbDoc(new Uint8Array(readFileSync("public/samples/ElkPi.PcbDoc")), "ElkPi.PcbDoc");
const side = bestSide(pcb);
// the Elk Pi's TP1–TP10 are through-hole: reachable from both sides, so probe from the bottom
ok(side === "bottom", `Elk Pi probes from the bottom (got ${side})`);
ok(detect(pcb, "top").length === 10, "and its through-hole test points can be reached from the top too");
const keys = detect(pcb, side);
ok(keys.length === 10, `ten test points found (got ${keys.length})`);
const s: Settings = { ...DEFAULTS, side: "top" };
const fx = buildFixture(pcb, keys, s);
ok(fx.probes.map((p) => p.label).join(",") === "TP1,TP2,TP3,TP4,TP5,TP6,TP7,TP8,TP9,TP10", `probes in order: ${fx.probes.map((p) => p.label).join(",")}`);

// face down: a probe's fixture x mirrors its board x
const p0 = fx.probes[0];
ok(Math.abs(p0.f[0] - (pcb.bounds.max[0] - p0.at[0] + s.margin)) < 1e-9, "probing the top mirrors x");
const up = buildFixture(pcb, keys, { ...s, side: "bottom" });
ok(Math.abs(up.probes[0].f[0] - (up.probes[0].at[0] - pcb.bounds.min[0] + s.margin)) < 1e-9, "probing the bottom keeps x");

// every probe and tooling hole inside the board outline, and plates big enough
ok(fx.probes.every((p) => inside(p.f, fx.board)), "every probe lands inside the board");
ok(fx.tooling.length === 2 && fx.tooling[0].dowel === 2.5, `two tooling pins, 2.5 mm dowels for 2.75 mm holes (got ${fx.tooling.map((t) => t.dowel)})`);
ok(fx.fingers.length >= 3, `at least three push fingers (got ${fx.fingers.length})`);
ok(fx.fingers.every((f) => inside(f, fx.board)), "fingers press on the board");

// the nest window is the outline grown by the clearance
const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
const o = offset(sq, 0.5);
ok(Math.abs(o[0][0] + 0.5) < 1e-9 && Math.abs(o[2][1] - 10.5) < 1e-9, "offset grows a square by 0.5 mm");
const r = offset([...sq].reverse(), 0.5); // starts at (0, 10)
ok(Math.abs(r[0][0] + 0.5) < 1e-9 && Math.abs(r[0][1] - 10.5) < 1e-9, "offset grows a clockwise square too");

// heights
ok(Math.abs(fx.z.boardBottom - (s.probeT + s.tipFree - s.compress)) < 1e-9, `board sits at ${fx.z.boardBottom} mm`);

// DXF
const dxf = plateDxf(fx.plates[0]);
ok(dxf.includes("DRILL_1.75") && (dxf.match(/\r\nCIRCLE\r\n/g) ?? []).length === 4 + 10 + 2, "probe plate DXF: 4 corners, 10 probes, 2 dowels");
ok(dxf.trimEnd().endsWith("EOF"), "DXF ends with EOF");
ok(probeCsv(fx).split("\r\n").length === 12, "CSV: a header and ten probes");

ok(!fx.checks.some((c) => /can't reach/.test(c.text)), "through-hole test points aren't reported as out of reach");
const fb = buildFixture(pcb, keys, { ...s, side: "bottom" });
console.log("\nchecks (bottom):", fb.checks.map((c) => `\n  ${c.level}: ${c.text}`).join(""));
console.log("\nchecks (top):", fx.checks.map((c) => `\n  ${c.level}: ${c.text}`).join(""));
console.log("pockets", fx.plates[0].pockets.length, "lid cut-outs", fx.plates.find((p) => p.key === "lid")!.cutouts.length, "size", fx.size.map((v) => v.toFixed(1)));
console.log("standoffs", fx.standoffs);
process.exit(fails ? 1 : 0);
