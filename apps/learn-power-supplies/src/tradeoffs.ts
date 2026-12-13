const tau = 2 * Math.PI;

// One rectangular pulse. Ignore cooling and arcing in this short-window illustration.
export function fusePulse(amps: number, ms: number, threshold: number, fitted = true) {
  const event = (threshold * 1000) / (amps * amps);
  const open = fitted && event <= ms;
  const time = open ? event : ms;
  return {
    open,
    time,
    stress: (amps * amps * time) / 1000,
    demanded: (x: number) => (x * 100 < ms ? amps : 0),
    actual: (x: number) => (x * 100 < time ? amps : 0),
    integral: (x: number) => (amps * amps * Math.min(x * 100, time)) / 1000,
  };
}

// Ringing about the reverse voltage of D5 following commutation. The 20 nH loop starts
// with 2 A and rings against 200 pF. An optional series RC shunts the node.
// Backward Euler with 6000 steps over 120 ns resolves the fastest RC setting.
export function ring(pf: number, ohms: number, rail = 24) {
  const dt = 20e-12,
    L = 20e-9,
    C = 200e-12,
    R = 0.55,
    Cs = pf * 1e-12;
  const gL = dt / (L + R * dt),
    gC = C / dt,
    gS = Cs / (dt + ohms * Cs);
  let i = 2,
    v = 0,
    s = 0,
    peak = rail,
    heat = 0;
  const voltage = [rail],
    resistor = [0];
  for (let n = 1; n <= 6000; n++) {
    const history = i * (1 - R * gL);
    const next = (history + gC * v + gS * s) / (gL + gC + gS);
    const ir = gS * (next - s);
    if (Cs) s += (ir * dt) / Cs;
    heat += ir * ir * ohms * dt;
    i = history - gL * next;
    v = next;
    peak = Math.max(peak, v + rail);
    if (n % 10 === 0) {
      voltage.push(v + rail);
      resistor.push(ir);
    }
  }
  return { peak, voltage, resistor, energy: heat * 1e9 };
}

// Small-signal sinusoidal ripple, source impedance Rs. The load admittance
// is 1/R + jωC2. Multiply the series and shunt terms for Vin / Vout.
export function piResponse(kHz: number, uH: number, uF: number, fitted = true, ohms = 10) {
  const w = tau * kHz * 1000,
    Rs = 0.15,
    load = 1 / ohms,
    b1 = w * 10e-6,
    b2 = fitted ? w * uF * 1e-6 : 0;
  const r = fitted ? 0.12 : 0,
    x = fitted ? w * uH * 1e-6 : 0;
  const a = 1 + r * load - x * b2,
    b = r * b2 + x * load;
  const re = a - b * Rs * b1 + Rs * load,
    im = b + a * Rs * b1 + Rs * b2;
  const gain = 1 / Math.hypot(re, im),
    phase = -Math.atan2(im, re);
  const beforeGain = gain * Math.hypot(a, b);
  const wave = (g: number, p: number) => (t: number) => 100 * g * Math.sin(t * tau * 3 + p);
  const first = phase + Math.atan2(b, a);
  const c1 = wave(b1 * beforeGain, first + Math.PI / 2),
    c2 = wave(b2 * gain, phase + Math.PI / 2);
  const resistor = wave(load * gain, phase);
  const through = (t: number) => c2(t) + resistor(t),
    source = (t: number) => through(t) + c1(t);
  return {
    gain,
    beforeGain,
    db: 20 * Math.log10(gain),
    before: wave(beforeGain, first),
    after: wave(gain, phase),
    c1,
    c2,
    resistor,
    through,
    source,
  };
}

// A fixed common-mode current splits between two capacitive return paths.
// Separately estimate displacement current at line frequency.
export function yReturn(nF: number, volts: number, hz: number) {
  const cable = 0.1 / (0.1 + nF);
  return { cable, viaY: 1 - cable, microamps: tau * hz * volts * nF * 0.001 };
}

export function highFrequency(kHz: number, uH: number) {
  // 24 to 12 V ideal buck, 5 A average. All presets stay in continuous conduction.
  const delta = 6000 / (kHz * uH);
  const ripple = (delta * 1000) / (8 * kHz * 0.1); // mV for 100 µF
  return { delta, ripple, period: 1000 / kHz, loss: kHz * 0.012, required: 6000 / kHz };
}
export function switchLoss(gan: boolean, kHz: number, amps: number) {
  // Illustrative devices at matched 40 mΩ and duty 0.5 on a 48 V bus.
  const ns = gan ? 6 : 28,
    nC = gan ? 6 : 32,
    drive = gan ? 5 : 10;
  const conduction = amps * amps * 0.04 * 0.5;
  const overlap = 0.5 * 48 * amps * ns * kHz * 1e-6;
  const gate = nC * drive * kHz * 1e-6;
  return { ns, nC, drive, conduction, overlap, gate, total: conduction + overlap + gate };
}

// Ideal 5 W, discontinuous flyback. Transfer an entire packet of magnetic
// energy each cycle. The device comparison adds losses after the ideal solve.
export function chargerDrive(kHz: number, gan: boolean, bus: number) {
  const hz = kHz * 1000,
    L = 0.001,
    turns = 16,
    reflected = 5 * turns;
  const energy = 5 / hz,
    peak = Math.sqrt((2 * energy) / L);
  const on = (L * peak * hz) / bus,
    off = (L * peak * hz) / reflected;
  const ns = gan ? 6 : 28;
  const gate = (gan ? 6 * 5 : 32 * 10) * 1e-9 * hz;
  const edge = 0.5 * (bus + reflected) * peak * ns * 1e-9 * hz;
  const copper = ((peak ** 2 * on) / 3) * 2;
  return {
    peak,
    on,
    off,
    energy,
    ns,
    gate,
    edge,
    copper,
    loss: gate + edge + copper,
    primary: (x: number) => (x < on ? (peak * x) / on : 0),
    secondary: (x: number) => (x >= on ? turns * peak * Math.max(0, 1 - (x - on) / off) : 0),
    drain: (x: number) => (x < on ? 0 : bus + (x < on + off ? reflected : 0)),
  };
}

// One repeatable feedback fault. The idealized current-limited source stays
// powered for the whole window, even after the command returns to 5 V.
export function crowbar(fitted: boolean, fault: boolean, threshold: number) {
  const demand = (x: number) => (fault ? 5 + Math.min(3, Math.max(0, (x - 0.2) * 10), Math.max(0, (0.8 - x) * 15)) : 5);
  const trip = fault && fitted && threshold <= 8 ? 0.2 + (threshold - 5) / 10 : Infinity;
  const latched = (x: number) => x >= trip;
  const volts = (x: number) => (latched(x) ? 1 : demand(x));
  return {
    demand,
    trip,
    latched,
    volts,
    peak: Number.isFinite(trip) ? threshold : demand(0.5),
    current: (x: number) => (latched(x) ? 2 - volts(x) / 5 : 0),
  };
}

// First-order common-mode equivalent. L is the effective inductance per
// conductor for equal, in-phase currents. Perfect coupling in differential mode.
export function chokeResponse(kHz: number, mH: number, fitted: boolean, common = true) {
  const ratio = fitted && common ? (tau * kHz * mH) / 50 : 0;
  const gain = 1 / Math.hypot(1, ratio);
  const phase = Math.atan(ratio);
  const reference = (x: number) => Math.sin(3 * tau * x);
  const line = (x: number) => gain * Math.sin(3 * tau * x - phase);
  return {
    gain,
    attenuation: -20 * Math.log10(gain),
    reference,
    line,
    neutral: (x: number) => (common ? 1 : -1) * line(x),
  };
}
