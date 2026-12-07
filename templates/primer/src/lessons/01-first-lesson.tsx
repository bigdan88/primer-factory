import { box, cyl, defineLesson, glow, label, type Prim } from "@primer/kit";

/** Scene parts live in plain functions so lessons and thumbnails can share them. */
function stack(n: number, lit: boolean, onClick?: () => void): Prim[] {
  const out: Prim[] = [box(0, 0, 0, 40, 40, 3, "#e9dcc3")];
  for (let i = 0; i < n; i++) out.push(box(12, 12, 3 + i * 6, 16, 16, 6, i === n - 1 ? "#19a59a" : "#2f4c97", { onClick, title: "Click to add a block" }));
  out.push(cyl(20, 20, 3 + n * 6, 3, 2, lit ? "#f2a93b" : "#8a8676"));
  if (lit) out.push(glow([20, 20, 5 + n * 6], 22, "#ffcf6b", 1));
  return out;
}

export default defineLesson({
  id: "first",
  title: "Your first lesson",
  summary: "Replace this with the idea the learner should leave with. One sentence of why, one of how.",
  bullets: [
    { icon: "hand", text: <>Click the stack to add a block</> },
    { icon: "play", text: <>Press ▶ to run the code</> },
    { icon: "spark", text: <>Click the orange value in the code to change it</> },
  ],
  params: [{ key: "n", label: "Blocks", options: [1, 2, 3, 4, 5], initial: 3, control: true }],
  code: `// pseudo-code is fine: keep it short
let blocks = {{n}};
while (true) {
  light(blocks % 2 == 0);
  wait(500);
  blocks = blocks + 1;
}`,
  codeLang: "js",
  simulate: ({ params, t, running }) => {
    const n = Number(params.n) + (running ? Math.floor(t / 500) : 0);
    const lit = running && n % 2 === 0;
    return { lit, status: running ? `blocks = ${n} → light ${lit ? "on" : "off"}` : "Press ▶ to run" };
  },
  scene: ({ params, sim, cycle }) => ({
    prims: [
      ...stack(Number(params.n), sim.lit, () => cycle("n")),
      label([20, 20, 3 + Number(params.n) * 6], "The stack", "Each label gets a short\nexplanation on hover.", { dx: 18, dy: -18 }),
    ],
  }),
  thumb: { prims: stack(3, true) },
});
