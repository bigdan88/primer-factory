import type { Params } from "@primer/kit";

// The order also drives the lesson strip, direct links and the Next button.
export const buildSteps = [
  ["input", "AC inlet", "Start with AC"],
  ["fuse", "Fuse F1", "Add fuse"],
  ["rectify", "Full-wave bridge BR1", "Add rectifier"],
  ["smooth", "Bulk capacitor C1", "Add C1"],
  ["switch", "PWM + Q1", "Add switch"],
  ["flyback", "T1 + D5 + C4", "Add flyback"],
  ["regulate", "Feedback + USB", "Add feedback"],
  ["snubber", "Snubber R3 + C3", "Add snubber"],
  ["pi", "π filter L1 + C2", "Add π filter"],
  ["y-cap", "Y capacitor CY", "Add Y cap"],
  ["cmc", "Common-mode choke L2", "Add choke"],
  ["scr", "SCR + monitor", "Add crowbar"],
  ["frequency", "Switching rate", "Tune PWM"],
  ["gan", "Switch material", "Compare GaN"],
  ["meet", "Finished supply", "Review supply"],
] as const;
export const stepIndex = (id: string) => buildSteps.findIndex(([slug]) => slug === id);
export const isDC = (id: string) => id === "buck" || id === "boost";

export function assembly(id: string, p: Params, params: Params) {
  const step = stepIndex(id);
  const reached = (name: (typeof buildSteps)[number][0]) => step >= stepIndex(name);
  return {
    dc: isDC(id) ? id : "",
    bulk: +p.bulk,
    turns: id === "flyback" ? +params.n : 16,
    fuse: reached("fuse") && p.protection === "Fitted",
    bridge: reached("rectify"),
    half: id === "rectify" && params.mode === "half-wave",
    reservoir: reached("smooth"),
    switching: reached("switch"),
    transformer: reached("flyback"),
    usb: reached("regulate"),
    loop: reached("regulate") && (id !== "regulate" || params.loop !== "open"),
    snubber: reached("snubber") && +p.cap > 0,
    pi: reached("pi") && p.filter === "C–L–C",
    cy: reached("y-cap") && +p.cy > 0,
    cmc: reached("cmc") && p.cmMode !== "Bypass",
    cmInductance: Number(p.cmL ?? 1),
    dummy: id === "flyback" ? (params.flyLoad ?? 5) + " Ω" : id === "fuse" ? (p.amps ?? 8) + " A" : (p.w ?? 10) + " W",
    scr: reached("scr") && p.scr === "Fitted",
    gan: reached("frequency") && p.device === "GaN",
    outputCap: +p.c,
    choke: +p.l,
  };
}
export type Setup = ReturnType<typeof assembly>;
