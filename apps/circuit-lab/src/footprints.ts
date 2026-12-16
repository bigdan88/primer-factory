import { connectorPattern, spec } from "./connectors.ts";
import { isAmp, isBjt, isTransistor, pinNames, type Part } from "./model.ts";
import { profileOf, modified, type Profile } from "./catalog.ts";

// The order of pins in a schematic is part of the solver's API. It is *not*
// the manufacturer's pad numbering. Each land explicitly names its terminal.
// Dimensions in mm, component side, clockwise placement rotations, y down.
// Nominal teaching patterns; hole, land and courtyard sizes are estimates.
export type Land = {
  number: string;
  terminal?: number;
  function: string;
  x: number;
  y: number;
  w: number;
  h: number;
  drill: number;
};
export type Style =
  | "connector"
  | "axis"
  | "cement"
  | "chip"
  | "rectifier"
  | "can"
  | "coil"
  | "shield"
  | "led"
  | "sensor"
  | "terminal"
  | "switch"
  | "tact"
  | "dip"
  | "soic"
  | "sot"
  | "to92"
  | "to220"
  | "dfm"
  | "kbl";
export type Pattern = {
  code: string;
  style: Style;
  width: number;
  depth: number;
  height: number;
  lands: Land[];
  note?: string;
  color?: string;
};
export type PartStatus = "Selected" | "Edited" | "Generic" | "External" | "Module" | "Illustrative";
export type Fitted = {
  pattern: Pattern;
  status: PartStatus;
  reference?: Profile;
  mpn?: string;
  message: string;
  mount: "SMD" | "Through-hole";
};
const caps: Record<string, [number, number, number]> = {
  // Body diameter, lead pitch, can height. See each Panasonic profile's source.
  EEUFR1E471B: [10, 5, 12.5],
  EEUFM1E471: [10, 5, 16],
  EEUFR1E221B: [8, 5, 11.5],
  EEUFR1E102B: [10, 5, 20],
  EEUFR1E470B: [5, 5, 11],
  EEUFC1H3R3: [5, 2, 11],
};

function make(p: Part, ref?: Profile): Pattern {
  const { k } = p,
    id = ref?.id ?? "",
    pkg = ref?.housing;
  const names = pinNames(k);
  const land = (
    num: string | number,
    terminal: number | undefined,
    x: number,
    y: number,
    w = 1.8,
    h = w,
    drill = 0.9,
    fn?: string,
  ): Land => ({
    number: String(num),
    terminal,
    function: fn ?? (terminal === undefined ? "Unused" : names[terminal]),
    x,
    y,
    w,
    h,
    drill,
  });
  const body = (
    code: string,
    style: Style,
    width: number,
    depth: number,
    height: number,
    lands: Land[],
    note?: string,
  ): Pattern => ({ code, style, width, depth, height, lands, note });
  const pair = (pitch: number, w = 1.8, h = w, drill = 0.9, fn?: string[]) =>
    [-1, 1].map((n, i) => land(i + 1, i, (n * pitch) / 2, 0, w, h, drill, fn?.[i]));
  if (["dc", "ac", "current", "pulse", "lamp", "pwm"].includes(k) || id === "SS-5GL") {
    const fn =
      k === "ac"
        ? ["AC1", "AC2"]
        : k === "sw"
          ? ["COM", "NO"]
          : k === "lamp"
            ? ["1", "2"]
            : k === "pwm"
              ? ["IN", "OUT"]
              : ["+", "−"];
    return body(
      "2-way · 5.08 mm",
      "terminal",
      10.16,
      7.4,
      9.5,
      pair(5.08, 2.3, 2.3, 1.2, fn),
      ref?.mode === "equivalent"
        ? "Only the two simulated terminals are exposed. Connect a separate circuit or module here."
        : "Connect the external " +
            (k === "lamp" ? "lamp" : k === "sw" ? "switch" : "source") +
            " here. The board carries a two-pin terminal.",
    );
  }
  if (pkg === "0805" || pkg === "1206" || pkg === "0603") {
    const [w, h, pitch, pad, ph] =
      pkg === "0603"
        ? [1.6, 0.8, 1.6, 0.9, 0.95]
        : pkg === "0805"
          ? [2, 1.25, 2, 1.1, 1.4]
          : [3.2, 1.6, 3, 1.25, 1.8];
    return body(pkg, "chip", w, h, k === "c" ? 0.8 : 0.55, pair(pitch, pad, ph, 0));
  }
  if (k === "r")
    return pkg === "Cement"
      ? body("SQP-5 · 27 mm", "cement", 22, 9.5, 9, pair(27, 2.2, 2.2, 1.15))
      : body("Axial · 10 mm", "axis", 6.4, 2.5, 2.5, pair(10));
  if (k === "c") {
    const [dia, pitch, height] = caps[id] ?? [8, 5, 11];
    const polarized = !!ref || (p.advanced?.enabled && p.advanced.values.polar === 1);
    return body(
      "Radial Ø" + dia + " · " + pitch + " mm",
      "can",
      dia,
      dia,
      height,
      pair(pitch, pitch === 2 ? 1.4 : 1.8, pitch === 2 ? 1.4 : 1.8, 0.8, polarized ? ["+", "−"] : undefined),
    );
  }
  if (k === "l") {
    if (pkg === "MSS1260") return body("MSS1260", "shield", 12, 12, 6, pair(8.5, 4, 5.5, 0));
    const [dia, height, pitch] =
      id === "RLB0812-473KL" ? [8, 12, 5] : id === "RFB0810-103L" ? [9.5, 10, 5] : [8.8, 7.5, 5];
    return body("Radial Ø" + dia + " · " + pitch + " mm", "coil", dia, dia, height, pair(pitch));
  }
  if (k === "sw") {
    if (!ref) return body("SPST · 5 mm", "switch", 8, 4.5, 5, pair(5));
    return body(
      "B3F · 6 mm",
      "tact",
      6,
      6,
      4.3,
      [
        land(1, 0, -3.25, -2.25, 1.8, 1.8, 1, "A"),
        land(3, 1, -3.25, 2.25, 1.8, 1.8, 1, "B"),
        land(2, 0, 3.25, -2.25, 1.8, 1.8, 1, "A"),
        land(4, 1, 3.25, 2.25, 1.8, 1.8, 1, "B"),
      ],
      "Pads 1 and 2 are common, as are 3 and 4. Either pad in each pair can carry the connection.",
    );
  }
  if (isAmp(k)) {
    if (id === "TLV3201")
      return body("SOT-23-5", "sot", 1.65, 2.95, 1.2, [
        land(1, 0, -1.35, -0.95, 1.05, 0.55, 0),
        land(2, 1, -1.35, 0, 1.05, 0.55, 0),
        land(3, 2, -1.35, 0.95, 1.05, 0.55, 0),
        land(4, 3, 1.35, 0.95, 1.05, 0.55, 0),
        land(5, 4, 1.35, -0.95, 1.05, 0.55, 0),
      ]);
    const soic = id === "LM358B",
      single = id === "UA741";
    const map = single ? [6, 4, 3, 2, 7] : [1, 4, 3, 2, 8];
    const extra: Record<number, string> = single
      ? { 1: "Offset", 5: "Offset", 8: "NC" }
      : { 5: "IN2+", 6: "IN2−", 7: "OUT2" };
    const pitch = soic ? 1.27 : 2.54;
    const lands = Array.from({ length: 8 }, (_, i) => {
      const index = map.indexOf(i + 1),
        x = (i < 4 ? -1 : 1) * (soic ? 2.7 : 3.81),
        y = ((i < 4 ? i : 7 - i) - 1.5) * pitch;
      return land(
        i + 1,
        index < 0 ? undefined : index,
        x,
        y,
        soic ? 1.55 : 1.7,
        soic ? 0.65 : 1.7,
        soic ? 0 : 0.9,
        extra[i + 1],
      );
    });
    return body(
      soic ? "SOIC-8" : "DIP-8",
      soic ? "soic" : "dip",
      soic ? 3.9 : 6.4,
      soic ? 4.9 : 9.8,
      soic ? 1.75 : 3.6,
      lands,
      (ref ? "Package chosen for this device family. " : "") +
        (single
          ? "Offset pins and NC are outside the model."
          : "Only channel A is simulated. Review the spare channel before building."),
    );
  }
  if (k === "triac" || isTransistor(k)) {
    if (id === "AO3401A")
      return body("SOT-23", "sot", 1.6, 2.9, 1.15, [
        land(1, 2, -1.35, -0.95, 1.05, 0.72, 0),
        land(2, 1, -1.35, 0.95, 1.05, 0.72, 0),
        land(3, 0, 1.35, 0, 1.05, 0.72, 0),
      ]);
    const large =
      k === "triac" || pkg?.startsWith("TO-220") || (!ref && ["nmos", "pmos", "dpnp", "dnpn"].includes(k));
    // Terminal indices in physical pin order, viewed from the marked face.
    const map =
      k === "triac"
        ? [1, 0, 2]
        : large
          ? [2, 0, 1]
          : isBjt(k)
            ? id.startsWith("BC")
              ? [0, 2, 1]
              : [1, 2, 0]
            : k === "njfet"
              ? [0, 1, 2]
              : [1, 2, 0];
    const dia = large ? 1.9 : 1.7;
    return body(
      large ? (k === "triac" ? "TO-220AB" : "TO-220") : "TO-92 · formed",
      large ? "to220" : "to92",
      large ? 10.2 : 5.2,
      large ? 4.6 : 4.1,
      large ? 16 : 5.2,
      map.map((n, i) => land(i + 1, n, (i - 1) * 2.54, 0, dia, dia, large ? 1.1 : 0.85)),
      large
        ? "Pin 1 is at the left when facing the marked side."
        : "Formed leads on 2.54 mm centers. Check the lead order for the exact suffix.",
    );
  }
  if (k === "bridge") {
    if (pkg === "KBL")
      return body(
        "KBL · inline",
        "kbl",
        19,
        6.3,
        15,
        [2, 0, 1, 3].map((n, i) => land(names[n], n, (i - 1.5) * 5.08, 0, 2.6, 2.6, 1.6)),
      );
    return body("DFM · 4 pin", "dfm", 6.4, 8.2, 3.3, [
      land("+", 2, -3.81, -2.54),
      land("−", 3, -3.81, 2.54),
      land("AC1", 0, 3.81, -2.54),
      land("AC2", 1, 3.81, 2.54),
    ]);
  }
  if (k === "led") {
    return {
      ...body("LED Ø5 · 2.54 mm", "led", 5.8, 5.8, 8.6, [land("A", 0, -1.27, 0), land("K", 1, 1.27, 0)]),
      color: pkg?.includes("green") ? "#27b878" : pkg?.includes("blue") ? "#368df8" : "#ef5442",
    };
  }
  if (k === "photo") {
    const smd = pkg === "SMD";
    return body(
      smd ? "TEMD5010" : "BPW34",
      "sensor",
      smd ? 5 : 5.4,
      4.3,
      smd ? 1.75 : 3.2,
      [0, 1].map((i) =>
        land(names[i], i, (i - 0.5) * (smd ? 4.5 : 5.08), 0, smd ? 1.5 : 1.8, smd ? 3 : 1.8, smd ? 0 : 0.85),
      ),
    );
  }
  const band = k !== "tvs";
  if (pkg === "SMC" || pkg === "SMB" || k === "tvs") {
    const big = pkg === "SMC";
    return body(
      big ? "SMC" : "SMB",
      "rectifier",
      big ? 7 : 4.5,
      big ? 5.8 : 3.6,
      big ? 2.6 : 2.3,
      [0, 1].map((i) =>
        land(band ? names[i] : i + 1, i, (i - 0.5) * (big ? 7.5 : 5), 0, big ? 2.5 : 2.2, big ? 3.4 : 2.5, 0),
      ),
    );
  }
  const power = pkg === "DO-201AD",
    small = pkg === "DO-35" || (!ref && k === "signal");
  return body(
    power ? "DO-201AD" : small ? "DO-35" : "DO-41",
    "axis",
    power ? 9.5 : small ? 4 : 5.2,
    power ? 5.4 : small ? 1.9 : 2.7,
    power ? 5.4 : small ? 1.9 : 2.7,
    [0, 1].map((i) =>
      land(
        names[i],
        i,
        (i - 0.5) * (power ? 15 : 10),
        0,
        power ? 2.4 : 1.8,
        power ? 2.4 : 1.8,
        power ? 1.5 : 0.95,
      ),
    ),
  );
}

export function fitted(p: Part): Fitted {
  const reference = p.advanced?.enabled ? profileOf(p) : undefined;
  const pattern = p.k === "connector" ? connectorPattern(spec(p)) : make(p, reference);
  const status: PartStatus =
    reference?.mode === "equivalent"
      ? "Module"
      : pattern.style === "terminal"
        ? "External"
        : reference?.mode === "mirror"
          ? "Illustrative"
          : !reference
            ? "Generic"
            : modified(p) || p.fault
              ? "Edited"
              : "Selected";
  const message =
    p.k === "connector"
      ? ""
      : p.fault
        ? "Simulation fault enabled · " +
          p.fault +
          ". Restore the component in Circuit Lab before finalizing the parts list."
        : status === "Edited"
          ? "The model differs from the reference. Check the value and ratings before ordering."
          : status === "Generic"
            ? "Suggested footprint. Choose a part in Circuit Lab to attach its manufacturer reference."
            : status === "Illustrative"
              ? "Illustrative model with no purchasable part number."
              : (pattern.note ?? "");
  return {
    pattern,
    status,
    reference,
    mpn: status === "Selected" ? reference?.id : undefined,
    message,
    mount: pattern.lands[0].drill ? "Through-hole" : "SMD",
  };
}

export function extent(pattern: Pattern, rot = 0) {
  const w = Math.max(pattern.width / 2, ...pattern.lands.map((l) => Math.abs(l.x) + l.w / 2)) + 0.45;
  const h = Math.max(pattern.depth / 2, ...pattern.lands.map((l) => Math.abs(l.y) + l.h / 2)) + 0.45;
  return rot % 2 ? { w: h, h: w } : { w, h };
}
