const tau = 2 * Math.PI;

// One rectangular pulse. Ignore cooling and arcing in this short-window illustration.
export function fusePulse(amps: number, ms: number, threshold: number) {
  const event = (threshold * 1000) / (amps * amps);
  const open = event <= ms;
  const time = Math.min(event, ms);
  return {
    open,
    time,
    stress: (amps * amps * time) / 1000,
    demanded: (x: number) => (x * 100 < ms ? amps : 0),
    actual: (x: number) => (x * 100 < time ? amps : 0),
    integral: (x: number) => (amps * amps * Math.min(x * 100, time)) / 1000,
  };
}

// Ringing about a 24 V rail following commutation. The 20 nH loop starts
// with 2 A and rings against 200 pF. An optional series RC shunts the node.
// Backward Euler with 6000 steps over 120 ns resolves the fastest RC setting.
export function ring(pf: number, ohms: number) {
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
    peak = 24,
    heat = 0;
  const voltage = [24],
    resistor = [0];
  for (let n = 1; n <= 6000; n++) {
    const history = i * (1 - R * gL);
    const next = (history + gC * v + gS * s) / (gL + gC + gS);
    const ir = gS * (next - s);
    if (Cs) s += (ir * dt) / Cs;
    heat += ir * ir * ohms * dt;
    i = history - gL * next;
    v = next;
    peak = Math.max(peak, v + 24);
    if (n % 10 === 0) {
      voltage.push(v + 24);
      resistor.push(ir);
    }
  }
  return { peak, voltage, resistor, energy: heat * 1e9 };
}

// Small-signal sinusoidal ripple, source impedance Rs. The load admittance
// is 1/R + jωC2. Multiply the series and shunt terms for Vin / Vout.
export function piResponse(kHz: number, uH: number, uF: number) {
  const w = tau * kHz * 1000,
    Rs = 0.15,
    load = 0.1,
    b1 = w * 10e-6,
    b2 = w * uF * 1e-6;
  const r = 0.12,
    x = w * uH * 1e-6;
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
