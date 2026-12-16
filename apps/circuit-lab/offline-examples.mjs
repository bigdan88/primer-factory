// Run with Node 24 after the gallery's offline build. The example pages
// use the regular project/share readers and leave default models alone.
import { fileURLToPath } from "node:url";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { starters, starterDesign } from "./src/boardExamples.ts";
import { colors } from "../pcb-design-lab/src/stack.ts";
import { geometry, check } from "../pcb-design-lab/src/board.ts";
import { routedExamples } from "../pcb-design-lab/src/routedExamples.ts";
import { cadPack } from "../pcb-design-lab/src/cadPack.ts";
import { drillSize, shapeNames } from "../pcb-design-lab/src/outline.ts";
import { encodeLayout } from "../pcb-design-lab/src/links.ts";
import { saveBoard, partsList, netList } from "../pcb-design-lab/src/files.ts";
import { extent } from "./src/footprints.ts";
import { saveFile, readFile, encodeShare } from "./src/projects.ts";
import { simulate, mean, span } from "./src/solver.ts";
import { assess, exceeded } from "./src/ratings.ts";
import { modelReport, precision } from "./src/modelReport.ts";
import assert from "node:assert/strict";
const root = process.argv[2] || fileURLToPath(new URL("../../dist/Primer%20Suite/", import.meta.url));
if (!existsSync(join(root, "circuit-lab/index.html"))) throw Error("Run npm run offline first.");
const dir = join(root, "Circuit Lab examples");
mkdirSync(dir, { recursive: true });
const cards = [];
const configs = {
  supply: {
    prompt: "Compare the two 470 µF profiles in C1. On the board, check whether that change needs new copper.",
    metric: (r) => precision(span(r.traces.R1.volts), "V", 4) + " peak to peak across R1",
  },
  mosfet: {
    prompt:
      "Select M1 and compare the IRLZ44N with the 2N7000TA. Review the change and try rerouting the three affected traces.",
    metric: (r) => precision(Math.max(...r.traces.M1.amps), "A", 4) + " peak drain current",
  },
  led: {
    prompt:
      "Find the 0603 resistor on the board. Select ANODE, then follow the signal back to the schematic. Compare the red and blue LEDs.",
    metric: (r) => precision(mean(r.traces.LED1.amps), "A", 4) + " through the red LED",
  },
  opamp: {
    prompt:
      "Select the feedback net FB. Follow the copper back to U1, then inspect the three unused pads of the dual op-amp.",
    metric: (r) => precision(span(r.traces.U1.volts), "V", 4) + " peak to peak at OUT",
  },
};

// Draw the solved board using its pad locations and copper layers.
function boardArt(b) {
  const { width: w, height: h } = b,
    g = geometry(b);
  return `<svg aria-hidden="true" viewBox="-1 -1 ${w + 2} ${h + 2}">
    <path d="${g.edge.path}" fill-rule="evenodd" fill="#0e4949" stroke="#73c4ad" stroke-width=".35"/>
    ${g.holes.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${drillSize(b) / 2}" fill="#142e40" stroke="#dfb66f" stroke-width=".46"/>`).join("")}
    ${b.routes.flatMap((r) => r.legs.map((leg) => `<polyline points="${leg.points.map((p) => p.join(",")).join(" ")}" stroke="${colors[leg.layer]}" stroke-linejoin="round" fill="none" stroke-width="${Math.max(0.55, r.width)}"/>`)).join("")}
    ${g.sites
      .map((s) => {
        const { w, h } = extent(s.fit.pattern, s.p.rot);
        return `<g transform="translate(${s.x} ${s.y})">
        <rect x="${-w}" y="${-h}" width="${2 * w}" height="${2 * h}" fill="#16343f" stroke="#98d6ca" stroke-width=".2" rx=".45"/>
        <text y="${-h - 0.8}" fill="#ebffeb" font-family="monospace" font-size="2.5" text-anchor="middle">${s.p.id}</text>
      </g>`;
      })
      .join("")}
    ${[...g.pads, ...g.spares].map((p) => (p.drill ? `<circle cx="${p.x}" cy="${p.y}" r="${p.w / 2}" fill="#ffd68a"/>` : `<rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" fill="${p.net < 0 ? "#64898e" : "#ffd68a"}"/>`)).join("")}
  </svg>`;
}
for (const row of routedExamples) {
  const b = row.make();
  const c = starters.find((x) => x.id === row.id);
  const d = c ? starterDesign(c) : b.design;
  if (c) assert.equal(d.parts.filter((p) => p.advanced).length, Object.keys(c.parts).length);
  const file = saveFile(d);
  const valid = readFile(file);
  const r = simulate(valid);
  if (c) {
    assert.deepEqual(r.warnings, []);
    for (const p of d.parts) assert.deepEqual(exceeded(assess(p, r)), []);
  }
  writeFileSync(join(dir, row.id + ".circuit.json"), file);
  writeFileSync(join(dir, row.id + ".csv"), c ? modelReport(valid, r) : netList(b));
  const label = c ? configs[row.id].metric(r) : "16 signals on four copper layers";
  const report = check(b);
  assert.equal(report.issues.length + report.missing.length, 0);
  writeFileSync(join(dir, row.id + ".pcb.json"), saveBoard(b));
  writeFileSync(join(dir, row.id + "-parts.csv"), partsList(b));
  const pack = cadPack(b);
  assert.equal(pack.warning, "");
  writeFileSync(join(dir, row.id + "-CAD.zip"), pack.bytes);
  const app = "../circuit-lab/index.html";
  console.log(row.name, label, b.routes.length + " traces");
  cards.push(`<article>
    <div class="index">0${cards.length + 1}　/　${shapeNames[b.outline.kind]}　/　${b.width} × ${b.height} mm</div>
    <h2>${row.name}</h2>
    <div class="preview">${boardArt(b)}<div class="metric">${label}</div></div>
    <p>${c ? configs[row.id].prompt : "Select J1 to inspect the 16-pin ribbon header. Follow the odd pins to J2 and the even pins to J3. Switch to Copper in the 3D view to isolate each layer."}</p>
    <div class="actions"><a class="open" href="${app}${encodeShare(valid)}">${c ? "Simulate" : "Pin map"} <span>→</span></a>
    <a class="open board" href="${app}#layout=${encodeLayout(b)}&amp;view=pcb">Routed PCB <span>→</span></a></div>
    <div class="files">
      <a class="cad" href="${row.id}-CAD.zip" download>CAD ZIP ↓</a>
      <a href="${row.id}.circuit.json" download>Project JSON</a><a href="${row.id}.pcb.json" download>PCB JSON</a>
      <a href="${row.id}.csv" download>${c ? "Model CSV" : "Pin map CSV"}</a><a href="${row.id}-parts.csv" download>Parts CSV</a>
    </div></article>`);
}
writeFileSync(
  join(dir, "index.html"),
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>From schematic to PCB · Circuit Lab 2.0</title>
<style>${readFileSync(new URL("./examples.css", import.meta.url), "utf8")}</style>
<main><header><a href="../index.html">← All demos</a><b>PRIMER　/　CIRCUIT LAB 2.0</b></header>
<h1>From schematic to PCB</h1>
<p class="intro">Choose <strong>Simulate</strong> to test a circuit, then <strong>Design PCB</strong> to lay it out. Or open a <strong>Routed PCB</strong> and change its shape. The <strong>CAD ZIP</strong> includes the Altium board and schematic, KiCad layout and DXF outline.</p>
<section>${cards.join("")}</section>
<footer>Teaching models and nominal footprints. Verify components, pinouts and land patterns before fabrication.</footer></main></html>`,
);
