// Checks for the revision compare: node scripts/diff-check.mjs (bundled by `npm run check:diff`).
import { readFileSync } from "node:fs";
import { readPcbDoc, type Pcb } from "../src/altium";
import { diffBoards, madeUpEarlier } from "../src/diff";

const P = readPcbDoc(new Uint8Array(readFileSync("public/samples/ElkPi.PcbDoc")), "ElkPi.PcbDoc");
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) fails++; };
const clone = (p: Pcb): Pcb => ({ ...p, nets: [...p.nets], components: p.components.map((c) => ({ ...c })), pads: p.pads.map((d) => ({ ...d })) });

// 1. a board against itself
const self = diffBoards(P, P);
ok(self.parts.length === 0 && self.copper.length === 0 && self.renamed.length === 0, `same board: no changes (${self.parts.length} parts, ${self.copper.length} nets)`);

// 2. the same board with its parts listed in another order still matches (multichannel R1 ×6 included)
const shuffled = clone(P);
const perm = shuffled.components.map((_, i) => i).reverse();
const inv = new Map(perm.map((old, nw) => [old, nw]));
shuffled.components = perm.map((old, nw) => ({ ...P.components[old], index: nw }));
shuffled.pads = P.pads.map((d) => ({ ...d, comp: d.comp === 0xffff ? d.comp : inv.get(d.comp)! }));
ok(diffBoards(shuffled, P).parts.length === 0, "parts in another order: still no changes");

// 3. a net renamed everywhere is one rename, not a pin change on every part
const ren = clone(P);
const gi = P.nets.indexOf("MIDI_IN4") >= 0 ? P.nets.indexOf("MIDI_IN4") : 5;
ren.nets[gi] = "OLD_NAME";
const d3 = diffBoards(ren, P);
ok(d3.renamed.length === 1 && d3.renamed[0][1] === P.nets[gi] && d3.counts.nets === 0 && d3.copper.length === 0, `rename OLD_NAME → ${P.nets[gi]}: ${JSON.stringify(d3.renamed)}, ${d3.counts.nets} pin changes, ${d3.copper.length} copper nets`);

// 4. one pin moved to another net
const pin = clone(P);
const pad = pin.pads.findIndex((d) => d.comp !== 0xffff && d.net !== 0xffff && /^U\d/.test(P.components[d.comp].designator));
const other = P.nets.findIndex((n) => n === "GND") >= 0 ? P.nets.indexOf("GND") : 1;
pin.pads[pad] = { ...pin.pads[pad], net: other };
const d4 = diffBoards(pin, P);
const pd = d4.parts.find((p) => p.tags.includes("nets"));
ok(d4.parts.length === 1 && !!pd && pd.what[0].includes(P.nets[P.pads[pad].net]), `pin change: ${pd?.label} ${pd?.what.join("; ")}`);

// 5. the made-up earlier revision
const E = madeUpEarlier(P);
const d5 = diffBoards(E, P);
console.log("   made-up:", JSON.stringify(d5.counts));
for (const p of d5.parts) console.log(`     ${p.status.padEnd(8)} ${p.label.padEnd(10)} ${p.what.join("; ")}`);
for (const c of d5.copper.slice(0, 5)) console.log(`     copper ${c.net}: +${c.addLen.toFixed(1)} mm −${c.delLen.toFixed(1)} mm, vias +${c.addVias} −${c.delVias}`);
ok(d5.counts.added === 1 && d5.counts.removed === 0 && d5.counts.place === 1 && d5.counts.part === 2 && d5.counts.nets === 0 && d5.counts.copper === 1, "made-up: 1 added, 1 moved, 2 part changes, no pin changes, 1 net rerouted");
ok(E.components.length === P.components.length - 1 && E.pads.every((d) => d.comp === 0xffff || !!E.components[d.comp]), "made-up: part references renumbered");
// 6. the other way round: the part reads as removed and the routing as removed
const d6 = diffBoards(P, E);
const vout = d6.copper[0];
ok(d6.counts.removed === 1 && d6.counts.added === 0 && d6.copper.length === 1 && vout.delLen > 70 && vout.addLen === 0 && d6.del.tracks.length > 0,
  `reversed: ${d6.counts.removed} removed, ${vout?.net} −${vout?.delLen.toFixed(1)} mm`);
process.exit(fails ? 1 : 0);
