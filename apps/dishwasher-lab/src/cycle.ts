// One illustrative condensation-drying machine. Time is in simulated minutes.
export const parts = {
  inlet: {
    name: "Inlet valve",
    port: "J1",
    driver: "Valve driver",
    tag: "Fill",
    detail:
      "The solenoid opens the supply line. The water enters the sump, a shallow reservoir under the racks. The level sensor tells the controller when to stop filling.",
  },
  pump: {
    name: "Wash pump",
    port: "J2",
    driver: "Motor drive",
    tag: "Circulate",
    detail:
      "An impeller draws filtered water from the sump and pushes it through the heater to both arms. The same four litres make repeated trips through the dishes.",
  },
  heater: {
    name: "Inline heater",
    port: "J3",
    driver: "Power relay",
    tag: "Heat",
    detail:
      "The relay switches a heater in the wash loop. Here the controller requires water and circulation before heating. The temperature reading sets the cutoff.",
  },
  drain: {
    name: "Drain pump",
    port: "J4",
    driver: "Pump driver",
    tag: "Drain",
    detail:
      "This separate pump sends dirty water from the sump into the waste hose. Emptying the sump before the rinse keeps detergent out of the clean water.",
  },
  level: {
    name: "Level sensor",
    port: "J5",
    driver: "Pressure input",
    tag: "Level",
    detail:
      "Water depth changes pressure at the bottom of the tub. This model translates that signal to litres. An open inlet with no rise in level indicates a fill problem.",
  },
  temp: {
    name: "Temperature probe",
    port: "J6",
    driver: "Thermistor input",
    tag: "Temperature",
    detail:
      "A thermistor changes resistance with temperature. The controller reads that change and opens the heater relay when the circulating water reaches its target.",
  },
  arms: {
    name: "Spray arms",
    port: null,
    driver: "Water pressure",
    tag: "Spray",
    detail:
      "Angled jets push each arm around as they spray the dishes. The arms have no electric motor. Water pressure from the wash pump drives both of them.",
  },
  filter: {
    name: "Filter & sump",
    port: null,
    driver: "Gravity return",
    tag: "Return",
    detail:
      "Water falls back through a screen that catches food particles. The sump collects the filtered water below the racks so the wash pump can reuse it.",
  },
} as const;
export type Part = keyof typeof parts;
export const ids = Object.keys(parts) as Part[];
export const ports = ids.filter((k) => parts[k].port);
export const duration = 48;
export const stages = [
  {
    start: 0,
    title: "Fill",
    label: "First fill",
    key: "inlet",
    why: "Fresh water covers the sump. At four litres the controller closes the inlet and starts the wash pump.",
  },
  {
    start: 2,
    title: "Heated wash",
    label: "Wash",
    key: "pump",
    why: "Detergent mixes with moving water. The pump keeps the jets spinning as the heater brings the wash to 52 °C.",
  },
  {
    start: 17,
    title: "Drain",
    label: "Drain",
    key: "drain",
    why: "The jets stop. The drain pump sends the dirty wash water out through the waste hose.",
  },
  {
    start: 19,
    title: "Refill",
    label: "Refill",
    key: "level",
    why: "The inlet opens again. A second four litres of clean water replace the water that carried away the soil.",
  },
  {
    start: 21,
    title: "Hot rinse",
    label: "Rinse",
    key: "heater",
    why: "Fresh water removes detergent. The hotter 64 °C rinse stores heat in the dishes for drying.",
  },
  {
    start: 33,
    title: "Final drain",
    label: "Drain",
    key: "drain",
    why: "The last rinse leaves through the drain hose. The water is gone, but the dishes still hold heat.",
  },
  {
    start: 35,
    title: "Condensation dry",
    label: "Dry",
    key: "arms",
    why: "Moisture evaporates from the warm dishes and condenses on the cooler tub walls. Both pumps and the heater stay off.",
  },
] as const;
// Timers are part of this teaching program. The actuator command and
// the physical response are independent so students can find a mismatch.
export const cases = {
  inlet: {
    name: "Blocked inlet",
    symptom: "The tub stays empty",
    stage: 0,
    stop: 2,
    at: 1.2,
    code: "F01",
    why: "J1 commands the valve open. Flow is zero and the level stays flat. The dashed line shows a healthy fill.",
    alarm: "Fill timeout",
    result: "The sump never filled. The controller closes the valve and prevents circulation and heating.",
  },
  pump: {
    name: "Stalled wash pump",
    symptom: "No spray after filling",
    stage: 1,
    stop: 3.5,
    at: 2.7,
    code: "F02",
    why: "J2 is on, yet the spray flow is zero. With four litres in the tub the controller still needs circulation before it can heat.",
    alarm: "No circulation",
    result:
      "The wash pump did not establish flow. The program stops with the heater off and four litres still in the sump.",
  },
  heater: {
    name: "Open heater",
    symptom: "The wash stays cold",
    stage: 1,
    stop: 12,
    at: 9,
    code: "F03",
    why: "J3 requests heat. The water is circulating but heater power stays at zero. Compare the temperature with the dashed curve.",
    alarm: "No heat rise",
    result:
      "The temperature stayed at 24 °C for ten minutes of washing. The controller stops the pump and releases the heater command.",
  },
  drain: {
    name: "Blocked drain",
    symptom: "Water remains after wash",
    stage: 2,
    stop: 19,
    at: 18.2,
    code: "F04",
    why: "J4 commands the drain pump. The level stays at four litres instead of following the dashed curve down.",
    alarm: "Drain timeout",
    result:
      "The sump is still full at the end of the drain period. The controller cancels the refill and turns off the pump.",
  },
} as const;
export type Fault = keyof typeof cases;
export const caseIds = Object.keys(cases) as Fault[];
export function stateAt(request: number, problem: boolean | Fault = false) {
  const fault = problem === true ? "inlet" : problem || null;
  const info = fault ? cases[fault] : undefined;
  const span = info?.stop ?? duration;
  const t = Math.min(span, Math.max(0, request));
  const timeout = !!info && t >= span;
  const index = timeout ? info!.stage : stages.reduce((n, s, i) => (t >= s.start ? i : n), 0);
  const stage = stages[index],
    done = t === duration;
  const local = t - stage.start;
  const blocked = fault === "inlet";
  const valve = !timeout && (index === 0 || index === 3);
  const filling = valve && !blocked;
  const washPhase = index === 1 || index === 4,
    drainPhase = index === 2 || index === 5;
  const washRequest = washPhase && !timeout,
    drainRequest = drainPhase && !timeout;
  const washing = washRequest && fault !== "pump",
    draining = drainRequest && fault !== "drain";
  const litres = blocked
    ? 0
    : filling
      ? 2 * local
      : drainPhase
        ? fault === "drain"
          ? 4
          : 4 - 2 * local
        : washPhase
          ? 4
          : 0;
  const target = index === 1 ? 52 : index === 4 ? 64 : 0;
  const temp =
    litres === 0
      ? null
      : washPhase && fault !== "heater" && fault !== "pump"
        ? Math.min(target, 24 + local * (index === 1 ? 28 / 12 : 4))
        : drainPhase
          ? index === 2
            ? 52
            : 64
          : 24;
  const heatRequest = washing && temp !== null && temp < target;
  const heating = heatRequest && fault !== "heater";
  const recirc = washing ? 26 : 0;
  const used = blocked ? 0 : Math.min(4, t * 2) + Math.max(0, Math.min(4, (t - 19) * 2));
  const active: Record<Part, boolean> = {
    inlet: valve,
    pump: washRequest,
    heater: heatRequest,
    drain: drainRequest,
    level: !timeout && !done,
    temp: !timeout && temp !== null,
    arms: washing,
    filter: litres > 0,
  };
  const readings: Record<Part, string> = {
    inlet: filling ? "2 L/min" : "0 L/min",
    pump: recirc + " L/min",
    heater: heating ? "1.2 kW" : "0 kW",
    drain: draining ? "2 L/min" : "0 L/min",
    level: litres.toFixed(1) + " L",
    temp: temp === null ? "No water" : temp.toFixed(1) + " °C",
    arms: washing ? "Spinning" : "Still",
    filter: litres.toFixed(1) + " L",
  };
  return {
    t,
    stage,
    index,
    done,
    blocked,
    fault,
    info,
    span,
    timeout,
    valve,
    filling,
    washing,
    draining,
    litres,
    used,
    temp,
    target,
    heating,
    recirc,
    active,
    readings,
    drying: index === 6 && !done,
    armMinutes: fault === "pump" ? 0 : Math.min(15, Math.max(0, t - 2)) + Math.min(12, Math.max(0, t - 21)),
  };
}
export type Frame = ReturnType<typeof stateAt>;
export function clock(t: number) {
  const sec = Math.floor(t * 60);
  return [Math.floor(sec / 60), sec % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
