import { devices, type Part, type Design, type Kind } from "./model.ts";
import { assess, exceeded, type Check } from "./ratings.ts";
import { keys, description, binary, resolve, type Field } from "./parameters.ts";
import { profileOf, modelName, modified } from "./catalog.ts";
import type { Result } from "./solver.ts";

export function precision(n: number, unit: string, figures = 3) {
  const v = Math.abs(n);
  const prefix =
    v < 1e-13
      ? ([1, ""] as const)
      : v < 1e-6
        ? ([1e9, "n"] as const)
        : v < 0.001
          ? ([1e6, "µ"] as const)
          : v < 0.1
            ? ([1e3, "m"] as const)
            : v >= 1e6
              ? ([1e-6, "M"] as const)
              : v >= 1000
                ? ([1e-3, "k"] as const)
                : ([1, ""] as const);
  return +(v < 1e-13 ? 0 : n * prefix[0]).toPrecision(figures) + " " + prefix[1] + unit;
}
export function reading(c: Check) {
  return (
    precision(c.measured, c.unit, 4) + (c.over ? (c.minimum ? " < " : " > ") : " / ") + precision(c.limit, c.unit, 4)
  );
}
export function replacePart(d: Design, p: Part): Design {
  return { ...d, parts: d.parts.map((o) => (o.id === p.id ? p : o)) };
}
export function editValue(p: Part, key: Field, value: number): Part {
  return { ...p, advanced: { ...p.advanced!, values: { ...p.advanced!.values, [key]: value } } };
}
export function referenceType(p: Part) {
  const ref = profileOf(p);
  if (!p.advanced?.enabled) return "Basic";
  if (!ref) return "Custom";
  if (ref.mode === "mirror") return "Hypothetical";
  if (ref.mode === "equivalent") return "Equivalent";
  if (modified(p) || p.fault) return "Reference only";
  return "Part";
}
export function modelReport(d: Design, r: Result) {
  const rows = [
    [
      "Designator",
      "Device",
      "Value",
      "Unit",
      "Frequency (Hz)",
      "Model",
      "Type",
      "Manufacturer",
      "Manufacturer part number",
      "Reference",
      "Package / setup",
      "Fault",
      "Average modeled loss (W)",
      "Rating checks",
      "Notes",
      "Additional parameters",
      "Source",
    ],
  ];
  for (const p of d.parts) {
    const m = resolve(p),
      ref = m && profileOf(p),
      kind = referenceType(p),
      a = assess(p, r);
    const values = m
      ? keys(p.k)
          .map((key) => {
            const { label, unit } = description(p.k, key);
            return label + " = " + (binary(key) ? (m[key] ? "yes" : "no") : m[key] + " " + unit);
          })
          .join(" | ")
      : "";
    rows.push([
      p.id,
      devices[p.k][0],
      String(p.v),
      devices[p.k][2],
      ["ac", "pulse", "pwm"].includes(p.k) ? String(p.hz) : "",
      modelName(p),
      kind,
      ref && ref.mode !== "mirror" ? ref.maker : "",
      kind === "Part" ? ref!.id : "",
      ref?.id ?? "",
      ref?.housing ?? "",
      p.fault ?? "",
      m && r.traces[p.id] && r.losses?.[p.id] !== undefined ? String(+r.losses[p.id].toPrecision(7)) : "",
      a.checks.map((c) => (c.over ? "OVER " : "") + c.label + " " + reading(c)).join(" | "),
      [...a.notes, ...r.warnings, ref?.note].filter(Boolean).join(" "),
      values,
      ref?.source ?? "",
    ]);
  }
  return "\uFEFF" + rows.map((row) => row.map((x) => '"' + x.replaceAll('"', '""') + '"').join(",")).join("\r\n");
}
export function overview(p: Part, r: Result) {
  const a = assess(p, r),
    out = exceeded(a);
  if (out.length)
    return {
      status: out.length + " outside range",
      warn: true,
      detail: out.map((c) => c.label + " " + reading(c)).join(" · "),
    };
  if (a.notes.length)
    return {
      status: a.notes.length + (a.notes.length === 1 ? " note" : " notes"),
      warn: true,
      detail: a.notes.join(" "),
    };
  return {
    status: a.checks.length ? a.checks.length + " checked" : "No limits",
    warn: false,
    detail: a.checks.map((c) => c.label + " " + reading(c)).join(" · "),
  };
}

export const modelTips: Record<Kind, string> = {
  connector: "Independent external contacts.",
  c: "ESR adds a jump when current changes. Watch the ripple on B, then switch to startup to see the charging current.",
  r: "Set a body temperature above 25 °C to see drift. Tolerance sets the spread in Monte Carlo.",
  l: "Watch winding current as the core saturates. DCR also causes a steady voltage drop.",
  lamp: "Start cold and watch the surge fade as the filament heats up.",
  dc: "A higher source resistance pulls the terminal voltage down under load. Use startup to see soft start.",
  ac: "The load draws current through the source resistance. Phase and bias trims add to any imported settings.",
  current: "A finite output resistance lets the current depend on terminal voltage. Try changing the body temperature.",
  pulse: "Use startup to check the delay. High time includes both ramps. Keep edge times longer than one sample.",
  sw: "Compare the closed contact drop with the open contact leakage. Capacitance can also pass fast edges.",
  triac: "Higher holding current releases a latched TRIAC earlier. An external gate overrides automatic firing.",
  pwm: "Compare conduction losses at a fixed duty cycle. Reverse current can flow through the body diode.",
  bridge: "Two junctions conduct at once. Drop, resistance, capacitance and leakage apply to each of the four diodes.",
  diode: "The voltage is specified at the test current. The fitted slope sets how much it changes with load.",
  signal: "Use a fast input edge to see how the junction capacitance couples a transient through a blocking diode.",
  schottky: "The trade-off is forward drop versus reverse leakage. Watch current on the blocked half-cycle.",
  led: "Try the same resistor with two LED colors. A different forward voltage changes the current.",
  photo: "Increase the photocurrent for brighter light. Junction capacitance slows a high-resistance detector.",
  zener:
    "The breakdown voltage is measured at the test current. Vary the load to see the effect of dynamic resistance.",
  tvs: "Look at both polarities. The breakdown slope sets how far the voltage rises as surge current increases.",
  npn: "The base resistor controls drive. In saturation the knee and slope set the remaining collector voltage.",
  pnp: "Pull the base below the emitter. Compare the saturation drop as collector current rises.",
  dnpn: "A Darlington can use less base current. Two base junctions and a larger saturation drop reduce headroom.",
  dpnp: "A high-side Darlington needs two junction drops of base drive. Compare the lost voltage across the pair.",
  nmos: "Threshold starts conduction. Compare gate drive with the reference VGS used for the on-resistance fit.",
  pmos: "Pull the gate below the source. The reference drive is a magnitude, while the threshold is negative.",
  ndmos: "The channel conducts at zero gate bias. Negative VGS reduces the current toward cutoff.",
  pdmos: "The two teaching profiles reverse the polarity of N-channel references. A positive VGS closes the channel.",
  njfet: "IDSS describes the current in saturation at zero gate bias. A negative gate bias reduces conduction.",
  pjfet: "IDSS is a magnitude. Raise the gate above the source to move toward cutoff.",
  opamp: "Try a faster input. Bandwidth limits small signals, while slew rate limits large voltage changes.",
  comparator: "Open collector needs a pull-up on OUT. Hysteresis separates the rising and falling thresholds.",
};
