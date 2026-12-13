import type { Setup } from "./assembly";
import { layout } from "./layout";

export function compareParts(before: Setup | undefined, after: Setup) {
  const old = before ? layout(before).parts : [],
    next = layout(after).parts;
  const added = next.filter((p) => !old.some((q) => p.ref === q.ref));
  const removed = old.filter((p) => !next.some((q) => p.ref === q.ref));
  const moved = next.filter((p) => old.some((q) => p.ref === q.ref && (q.x !== p.x || q.z !== p.z)));
  const modified = next.filter((p) =>
    old.some((q) => p.ref === q.ref && q.value !== p.value && q.x === p.x && q.z === p.z),
  );
  return { added, removed, moved, modified };
}

export function explanation(id: string, s: Setup) {
  const text: Record<string, string> = {
    input: "RT closes the circuit across the AC test sockets.",
    fuse: s.fuse
      ? "F1 goes in series. RT now requests a fault pulse."
      : "F1 is bypassed. RT requests the same fault pulse.",
    rectify: s.half ? "D1 passes one half-cycle into RT." : "BR1 replaces the sockets. RT moves to its DC output.",
    smooth: "C1 goes across RT to supply current between peaks.",
    switch: "U1 drives Q1. RT moves into the switched path.",
    flyback: "T1 replaces RT. D5 and C4 feed a new isolated load.",
    regulate: s.loop
      ? "USB replaces RT. U2 sends feedback to U1."
      : "USB replaces RT. The feedback path is disconnected.",
    snubber: s.snubber ? "R3 and C3 form a series branch across D5." : "R3 and C3 are removed. D5 rings freely.",
    pi: s.pi ? "L1 separates C4 from USB. C2 goes across USB." : "C4 feeds USB directly. L1 and C2 are removed.",
    "y-cap": s.cy
      ? "CY links the two returns for high-frequency noise."
      : "CY is removed. More noise returns via the cable.",
    cmc: s.cmc ? "L2 goes before BR1, one winding in each AC wire." : "Both AC wires bypass L2 and feed BR1 directly.",
    scr: s.scr ? "U4 monitors USB and triggers SCR1 across the output." : "The monitor and crowbar are disconnected.",
    frequency: "Tune U1’s pulse rate. The transformer stays in place.",
    gan: s.gan
      ? "Q1 now uses GaN. Compare the two turn-off edges."
      : "Q1 is silicon. Choose GaN to replace the switch.",
    meet: "Review the charger with your chosen parts and settings.",
  };
  return text[id] ?? "";
}
