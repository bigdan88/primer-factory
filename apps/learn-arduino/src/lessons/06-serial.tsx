import { box, defineLesson, label, line, type Prim } from "@primer/kit";
import { BT, unoBoard } from "../parts";

const bauds = [9600, 115200];

/** What a serial monitor shows when the speeds don't agree. */
function garble(s: string, seed: number) {
  const junk = "⸮�ÿ¥x~ðþ";
  return s.split("").map((_, i) => junk[(i * 7 + seed * 3) % junk.length]).join("");
}

function usbCable(): Prim[] {
  return [
    box(-14, 11.5, BT + 1.5, 8, 8, 7.5, "#3a3d48"),
    box(-30, 13.5, BT + 3, 16, 4, 4, "#4a4e5c"),
    line([[-30, 15.5, BT + 5], [-46, 15.5, BT + 5], [-58, 26, BT + 1]], "#4a4e5c", { width: 3.2, outline: true, layer: "overlay" }),
  ];
}

export default defineLesson({
  id: "serial",
  title: "Talk over Serial",
  summary:
    "The USB cable is also a conversation. Serial.print() sends text to your computer one bit at a time, and the Serial Monitor shows it. Both sides must agree on the speed (the baud rate), or you get gibberish.",
  bullets: [
    { icon: "terminal", text: <>Print with <code>Serial.println()</code></> },
    { icon: "bolt", text: <>Watch the TX light flash on every message</> },
    { icon: "gear", text: <>Set the monitor to a different baud and see what happens</> },
  ],
  params: [
    { key: "baud", label: "Sketch baud", options: bauds, initial: 9600 },
    { key: "wait", label: "Every", options: [250, 500, 1000], initial: 500 },
    { key: "monitor", label: "Monitor baud", options: bauds, initial: 9600, control: true },
  ],
  code: `int count = 0;

void setup() {
  Serial.begin({{baud}});
}

void loop() {
  Serial.print("Hello #");
  Serial.println(count);
  count = count + 1;
  delay({{wait}});
}`,
  simulate: ({ params, t, running }) => {
    const wait = Number(params.wait);
    const n = running ? Math.floor(t / wait) + 1 : 0;
    const ok = params.baud === params.monitor;
    const from = Math.max(0, n - 40);
    const console = Array.from({ length: n - from }, (_, i) => {
      const s = `Hello #${from + i}`;
      return ok ? s : garble(s, from + i);
    });
    const tx = running && t % wait < 90 ? 1 : 0;
    return {
      tx,
      console,
      status: running ? (ok ? `${params.baud} baud · ${n} lines sent` : `⚠ sketch at ${params.baud}, monitor at ${params.monitor}`) : "Press ▶ to open the Serial Monitor",
    };
  },
  scene: ({ sim }) => ({
    prims: [
      ...unoBoard({ tx: sim.tx, builtin: 0 }),
      ...usbCable(),
      label([27, 13.2, BT + 0.8], "TX light", "Blinks when the board\nsends (transmits) data.", { dx: 18, dy: -34 }),
      label([-50, 20, BT + 4], "USB cable", "Power in, data both ways.", { dx: -14, dy: 16 }),
      label([18, 16, BT + 1.1], "USB chip", "Translates between serial\nand USB for your computer.", { dx: 14, dy: 30 }),
    ],
  }),
  thumb: { prims: usbCable() },
});
