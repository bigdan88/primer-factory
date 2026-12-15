import type { SceneArgs } from "@primer/kit";

// The controls share the sketch's time origin. Single stepping advances
// to the next write or sample, even for different HIGH and LOW delays.
export function instrument(id: string, { params: p, sim, t, running }: SceneArgs) {
  const ms = running ? t : 0;
  const wait = Number(p.wait);
  const sample = (interval: number) => ({
    next: (Math.floor(ms / interval) + 1) * interval,
    previous: Math.max(0, (Math.ceil(ms / interval) - 1) * interval),
  });
  if (id === "fade") {
    const b = Number(sim.b),
      duty = b / 255;
    const interval = 1000 / 490;
    return {
      name: "D9 · PWM at 490 Hz",
      reading:
        Math.round(duty * 100) +
        "% · HIGH " +
        (duty * interval).toFixed(2) +
        " ms · " +
        (5 * duty).toFixed(2) +
        " V avg",
      level: duty,
      ...sample(wait),
    };
  }
  if (id === "board" || id === "blink") {
    const on = Number(p.ms ?? p.on),
      off = Number(p.ms ?? p.off),
      period = on + off;
    const cycle = Math.floor(ms / period) * period;
    return {
      name: "D13 · " + +(1000 / period).toPrecision(3) + " Hz · " + Math.round((on * 100) / period) + "% duty",
      reading: running ? String(sim.status) : on + " ms HIGH · " + off + " ms LOW",
      level: sim.on ? 1 : 0,
      next: ms < cycle + on ? cycle + on : cycle + period,
      previous: Math.max(0, ms > cycle + on ? cycle + on : ms > cycle ? cycle : cycle - off),
    };
  }
  if (id === "knob")
    return {
      name: "A0 → D9 · analog input to PWM",
      reading:
        ((Number(p.value) * 5) / 1023).toFixed(2) + " V · " + Math.round((100 * Number(sim.bright)) / 255) + "% duty",
      level: Number(sim.bright) / 255,
      ...sample(wait),
    };
  if (id === "serial")
    return {
      name: "UART · " + p.baud + " → " + p.monitor + " baud",
      reading:
        p.baud === p.monitor
          ? "Matched · " + (running ? Math.floor(ms / wait) + 1 : 0) + " messages"
          : "Mismatch · match monitor speed",
      ...sample(wait),
    };
  return {
    name: "D2 · digital input",
    reading: running ? String(sim.status) : "Run, then hold the button",
    level: sim.pressed ? 1 : 0,
  };
}
