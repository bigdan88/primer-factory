// Run with Node 24 after the gallery's offline build. The example pages
// use the regular project/share readers and leave default models alone.
import { fileURLToPath } from "node:url";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { library } from "./src/model.ts";
import { catalog, choose } from "./src/catalog.ts";
import { saveFile, readFile, encodeShare } from "./src/projects.ts";
import { simulate, mean, span } from "./src/solver.ts";
import { assess, exceeded } from "./src/ratings.ts";
import { modelReport, precision } from "./src/modelReport.ts";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../../dist/Primer%20Suite/", import.meta.url));
if (!existsSync(join(root, "circuit-lab/index.html"))) throw Error("Run npm run offline first.");
const dir = join(root, "Circuit Lab examples");
mkdirSync(dir, { recursive: true });
const cards = [];
const configs = [
  {
    starter: "Full-wave power supply",
    id: "supply",
    name: "Reservoir ripple",
    label: "Compare two capacitors",
    focus: "C1",
    parts: { C1: "EEUFM1E471", B1: "DF02M", V1: "166F12", R1: "SQP500JB-100R" },
    prompt:
      "In C1, open Tune & compare. Choose Specs and select EEUFR1E471B. Which two fields differ? Plot the comparison and turn on Δ only.",
    metric: (r) => precision(span(r.traces.R1.volts), "V", 4) + " peak to peak across R1",
  },
  {
    starter: "N-MOSFET gate drive",
    id: "mosfet",
    name: "Gate drive at 5 V",
    label: "Read a MOSFET transfer curve",
    focus: "M1",
    parts: { M1: "IRLZ44N", R1: "RC1206FR-071KL", R2: "SQP500JB-100R" },
    prompt:
      "In M1, open Tune & compare. Choose Part curve, select 2N7000TA as the reference and move the gate cursor to 5 V. Return to Circuit to see what the load allows.",
    metric: (r) => precision(Math.max(...r.traces.M1.amps), "A", 4) + " peak drain current",
  },
  {
    starter: "LED and resistor",
    id: "led",
    name: "LED color and current",
    label: "Change the forward drop",
    focus: "LED1",
    parts: { LED1: "WP7113ID", R1: "RC0603FR-07330RL" },
    prompt:
      "In LED1, open Tune & compare. Choose the blue WP7113QBC/D. Plot LED1 current against Before editing, keeping the same 330 Ω resistor. Explain the change in current.",
    metric: (r) => precision(mean(r.traces.LED1.amps), "A", 4) + " through the red LED",
  },
];
for (const c of configs) {
  const d = structuredClone(library.find((x) => x.name === c.starter));
  if (c.id === "supply") d.parts.find((p) => p.id === "V1").hz = 60;
  if (c.id === "led") d.parts.find((p) => p.id === "V1").v = 5;
  d.name = c.name;
  d.hint = c.prompt;
  d.focus = c.focus;
  d.parts = d.parts.map((p) =>
    c.parts[p.id]
      ? choose(
          p,
          catalog[p.k].find((q) => q.id === c.parts[p.id]),
        )
      : p,
  );
  assert.equal(d.parts.filter((p) => p.advanced).length, Object.keys(c.parts).length);
  const file = saveFile(d);
  const valid = readFile(file);
  const r = simulate(valid);
  assert.deepEqual(r.warnings, []);
  for (const p of d.parts) assert.deepEqual(exceeded(assess(p, r)), []);
  writeFileSync(join(dir, c.id + ".circuit.json"), file);
  writeFileSync(join(dir, c.id + ".csv"), modelReport(valid, r));
  const label = c.metric(r);
  console.log(c.name, label);
  cards.push(
    '<article><div class="index">0' +
      (cards.length + 1) +
      "  /  " +
      c.focus +
      "</div><h2>" +
      c.label +
      '</h2><div class="metric">' +
      label +
      "</div><p>" +
      c.prompt +
      '</p><a class="open" href="../circuit-lab/index.html' +
      encodeShare(valid) +
      '">Open ' +
      c.name +
      ' <span>→</span></a><div class="files"><a href="' +
      c.id +
      '.circuit.json" download>Project JSON</a><a href="' +
      c.id +
      '.csv" download>Model CSV</a></div></article>',
  );
}
writeFileSync(
  join(dir, "index.html"),
  '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Circuit Lab · Model experiments</title><style>' +
    readFileSync(new URL("./examples.css", import.meta.url), "utf8") +
    '</style><main><header><a href="../index.html">← All demos</a><b>PRIMER &nbsp; / &nbsp; CIRCUIT LAB 2.0</b></header><h1>Component experiments</h1><p class="intro">Each example opens a separate circuit with detailed models already checked. Your usual workspace stays intact. Use Projects to save a copy.</p><section>' +
    cards.join("") +
    "</section><footer>Values are simulated for these teaching examples. Check each profile for its data source and assumptions.</footer></main></html>",
);
