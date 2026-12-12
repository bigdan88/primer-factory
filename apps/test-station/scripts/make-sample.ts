/** Writes public/samples/elkpi-fixture.json with Fixture Lab's generator. Run once: see docs/engine/test-station.md */
import { readFileSync, writeFileSync } from "fs";
import { readPcbDoc } from "../../board-lab/src/altium";
import { buildFixture, detect, bestSide, DEFAULTS } from "../../fixture-lab/src/fixture";
import { fixtureJson } from "../../fixture-lab/src/export";
const pcb = readPcbDoc(new Uint8Array(readFileSync("../fixture-lab/public/samples/ElkPi.PcbDoc")), "ElkPi.PcbDoc");
const side = bestSide(pcb);
const s = { ...DEFAULTS, side };
writeFileSync("public/samples/elkpi-fixture.json", fixtureJson(buildFixture(pcb, detect(pcb, side), s), s, "ElkPi.PcbDoc") + "\n");
console.log("wrote public/samples/elkpi-fixture.json");
