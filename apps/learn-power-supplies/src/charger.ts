import type { Params } from "@primer/kit";
import { chargerDrive, piResponse, ring, yReturn } from "./tradeoffs";

export const sweep = 5200;
export const charger = {
  bulk: 22,
  w: 10,
  cmL: 1,
  cmMode: "Fitted",
  cmFreq: 100,
  protection: "Fitted",
  amps: 8,
  width: 8,
  limit: 1,
  cap: 680,
  r: 10,
  filter: "C–L–C",
  l: 10,
  c: 10,
  cy: 1,
  line: "230 V",
  device: "Silicon",
  khz: 100,
  scr: "Fitted",
  fault: "Normal",
  trip: 6,
};
export const lineV = (p: Params) => parseFloat(String(p.line));
export const busV = (p: Params) => (lineV(p) === 120 ? 170 : 325);
export const drive = (p: Params) => chargerDrive(+p.khz, p.device === "GaN", busV(p));
export const filter = (p: Params, khz = +p.khz) => piResponse(khz, +p.l, +p.c, p.filter === "C–L–C", 5);
export const d5 = (p: Params) => ring(+p.cap, +p.r, 5 + busV(p) / 16);
export const commonMode = (p: Params) => yReturn(+p.cy, lineV(p), lineV(p) === 120 ? 60 : 50);
