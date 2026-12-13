// Static thumbnails for the lesson strip. The interactive views share one charger.
import { box, line, type Prim } from "@primer/kit";
import { BT, silk } from "./parts";

function chip(x: number, y: number, name: string, tone: string, h = 5) {
  return box(x - 6, y - 3, BT, 12, 6, h, tone, {
    key: name,
    title: name,
    top: [{ kind: "text", at: [x, y], text: name, color: "#ffffff", font: "mono", size: 2.1 }],
  });
}
export function fusePart(x: number, y: number, open = false): Prim[] {
  return [
    box(x - 14, y - 4, BT, 28, 8, 2, "#414657"),
    box(x - 10, y - 3, BT + 2, 20, 6, 5, "#b9dfdb", { opacity: 0.55 }),
    ...[-12, 8].map((dx) => box(x + dx, y - 3, BT + 2, 4, 6, 5, "#c1cad1")),
    ...[-1, 1].map((dir) =>
      line(
        [
          [x + dir * 9, y, BT + 7.1],
          [x + dir * 5, y + 1, BT + 7.1],
          [x + dir * (open ? 2 : 0), y, BT + 7.1],
        ],
        open ? "#b23a2a" : "#cc682f",
        { width: 1.1 },
      ),
    ),
  ];
}
export function rcParts(x: number, y: number): Prim[] {
  return [chip(x, y, "Rsn", "#885539"), chip(x, y + 14, "Csn", "#32689b")];
}
export function yPart(x: number, y: number): Prim[] {
  return [
    chip(x, y, "CY", "#226baf", 10),
    ...[-1, 1].map((side) => box(x + side * 6 - 1, y - 1, BT, 2, 2, 4, "#b8c3d0")),
  ];
}
export function ganPart(x: number, y: number): Prim[] {
  return [
    box(x - 6, y - 5, BT, 12, 10, 2.5, "#242c3a", { key: "GaN", top: [silk([x, y], "GaN", 3)] }),
    ...[-1, 1].flatMap((dir) => [-3, 0, 3].map((d) => box(x + dir * 6 - 1, y + d - 1, BT, 2, 2, 1, "#d3b268"))),
  ];
}
