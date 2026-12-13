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
export function stateAt(request: number, blocked = false) {
  const t = Math.min(blocked ? 2 : duration, Math.max(0, request));
  const index = blocked ? 0 : stages.reduce((n, s, i) => (t >= s.start ? i : n), 0);
  const stage = stages[index],
    done = t === duration,
    timeout = blocked && t >= 2;
  const local = t - stage.start;
  const valve = !timeout && (index === 0 || index === 3),
    filling = valve && !blocked,
    washing = index === 1 || index === 4,
    draining = index === 2 || index === 5;
  const litres = blocked ? 0 : filling ? 2 * local : draining ? 4 - 2 * local : washing ? 4 : 0;
  const target = index === 1 ? 52 : index === 4 ? 64 : 0;
  const temp =
    litres === 0
      ? null
      : washing
        ? Math.min(target, 24 + local * (index === 1 ? 28 / 12 : 4))
        : draining
          ? index === 2
            ? 52
            : 64
          : 24;
  const heating = washing && temp !== null && temp < target;
  const recirc = washing ? 26 : 0;
  const used = blocked ? 0 : Math.min(4, t * 2) + Math.max(0, Math.min(4, (t - 19) * 2));
  const active: Record<Part, boolean> = {
    inlet: valve,
    pump: washing,
    heater: heating,
    drain: draining,
    level: !timeout && !done,
    temp: temp !== null,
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
    armMinutes: Math.min(15, Math.max(0, t - 2)) + Math.min(12, Math.max(0, t - 21)),
  };
}
export type Frame = ReturnType<typeof stateAt>;
export function clock(t: number) {
  const sec = Math.floor(t * 60);
  return [Math.floor(sec / 60), sec % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
