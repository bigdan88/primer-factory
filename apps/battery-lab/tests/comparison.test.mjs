import test from "node:test";
import assert from "node:assert/strict";
import { changeLabel, traceCSV, overlayData } from "../../../packages/kit/src/comparison.ts";
test("references use physical units and exported samples keep their own time axis", () => {
  assert.equal(changeLabel("50 min", "71 min"), "+21");
  assert.equal(changeLabel("90%", "82%"), "−8 pp");
  assert.equal(changeLabel("1.3 V", "800 mV"), "−500");
  assert.equal(changeLabel("1.3 V", "800 A"), "");
  const sample = { xUnit: "min", yUnit: "V", end: 108, cursor: 0, lines: [{ name: "Pack", samples: [16, 14, 11] }] };
  assert.equal(overlayData(sample, "min", "mV", 45).lines[0].samples[0], 16000);
  assert.equal(overlayData(sample, "rpm", "V", 20), undefined);
  const series = (end) => ({
    plots: new Map([["Pack voltage", { ...sample, end }]]),
    subtitle: "4S2P",
    readings: [],
    time: "0 min",
  });
  const csv = traceCSV(series(45), series(108));
  assert.match(csv, /held.+,108,"min",11,"V"/);
  assert.match(csv, /live.+,45,"min",11,"V"/);
});
