/**
 * Three ways to build the station from real instruments, each one the app can drive today.
 * Picking a kit sets the Bench page: links, presets and the meter's channel map.
 * Commands come from each family's programming guide; the bring-up checks confirm them on your unit.
 */
import type { FixtureFile, Sequence, Station } from "./model";
import { PSU_PRESETS, METER_PRESETS, isGround } from "./model";

export interface KitPart { role: string; model: string; link: string; note?: string }
export interface Kit {
  id: "lab" | "bench" | "usb";
  name: string;
  tag: string;
  cost: "$" | "$$" | "$$$";
  summary: string;
  parts: KitPart[];
  good: string[];
  watch: string[];
  bridge: boolean;
}

export const KITS: Kit[] = [
  {
    id: "lab", name: "Lab kit", tag: "Most accurate", cost: "$$$",
    summary: "A 3-output supply and a DAQ with a 20-channel multiplexer card, both on the LAN. Every probe has its own isolated channel, measured to 6½ digits.",
    parts: [
      { role: "Power supply", model: "Keysight E36313A (6 V / 10 A + 2 × 25 V / 2 A)", link: "LAN, through the bridge", note: "SCPI on port 5025" },
      { role: "Meter", model: "Keysight DAQ970A + DAQM901A mux card", link: "LAN, through the bridge", note: "Probe k → channel 100 + k, H and L per channel" },
      { role: "Relays and lid switch", model: "Numato 8-channel USB relay module", link: "USB, Web Serial", note: "Lid switch on GPIO 0: pick a model with GPIO inputs" },
      { role: "Board UART", model: "FTDI TTL-232R-3V3 cable", link: "USB, Web Serial" },
    ],
    good: ["Isolated, accurate readings on every probe", "Fast scans: no relay clicking to switch the meter", "Room to grow: 20 channels per card, 3 card slots"],
    watch: ["Costs the most", "Needs the bridge on the station PC (LAN instruments)"],
    bridge: true,
  },
  {
    id: "bench", name: "Bench kit", tag: "Good middle", cost: "$$",
    summary: "A common 3-output bench supply and a 4½-digit bench DMM on the LAN. A 16-channel relay module connects one probe at a time to the DMM.",
    parts: [
      { role: "Power supply", model: "Rigol DP832 (2 × 30 V / 3 A + 5 V / 3 A)", link: "LAN, through the bridge", note: "SCPI on port 5555" },
      { role: "Meter", model: "Siglent SDM3045X bench DMM", link: "LAN, through the bridge", note: "SCPI on port 5025" },
      { role: "Mux, relays and lid switch", model: "Numato 16-channel USB relay module", link: "USB, Web Serial", note: "Relays 0–8 switch probes to the DMM's HI; the rest are free; lid switch on GPIO 0" },
      { role: "Board UART", model: "FTDI TTL-232R-3V3 cable", link: "USB, Web Serial" },
    ],
    good: ["Instruments many labs already own", "Accurate enough for ±1 % limits", "The DMM is useful on its own between runs"],
    watch: ["Slower: a relay switches for every reading", "Relays 0–8 are taken by the mux", "Needs the bridge (LAN instruments)"],
    bridge: true,
  },
  {
    id: "usb", name: "USB kit", tag: "No bridge", cost: "$",
    summary: "Everything on USB, driven straight from the browser with Web Serial: works from the hosted site with nothing to install. A 10-bit ADC measures the probes, through dividers.",
    parts: [
      { role: "Power supply", model: "Rigol DP832 on RS-232 (or any supply with RS-232 SCPI)", link: "USB–RS-232 adapter, Web Serial", note: "Set the supply's baud to match the Bench page" },
      { role: "Meter", model: "Numato USB GPIO module with analog inputs", link: "USB, Web Serial", note: "Needs one ADC input per measured probe (9 for the Elk Pi): check the model's ADC count. Dividers for rails over 3 V." },
      { role: "Relays and lid switch", model: "Numato 8-channel USB relay module", link: "USB, Web Serial", note: "Lid switch on GPIO 0: pick a model with GPIO inputs" },
      { role: "Board UART", model: "FTDI TTL-232R-3V3 cable", link: "USB, Web Serial" },
    ],
    good: ["Cheapest", "No bridge: runs from the hosted page in Chrome or Edge", "Small enough to build into the fixture"],
    watch: ["10-bit ADC: about 3 mV steps at the pin, rough checks only", "Dividers on the interface board, then calibrate each channel", "Not isolated: the ADC shares ground with the station PC's USB"],
    bridge: false,
  },
];

/** Set the bench up for a kit. The meter changes, so its calibration is cleared. */
export function applyKit(kit: Kit, st: Station, fx: FixtureFile): Station {
  const measured = fx.probes.filter((p) => !isGround(p.net));
  const map = (f: (i: number) => string) => Object.fromEntries(measured.map((p, i) => [p.name, f(i)]));
  const psu = (preset: keyof typeof PSU_PRESETS, link: Station["psu"]["link"]) => {
    const p = PSU_PRESETS[preset];
    return { ...st.psu, link, preset, port: p.port, set: p.set, out: p.out, measV: p.measV, measI: p.measI, gap: p.gap ?? 0 };
  };
  const base: Station = { ...st, kit: kit.id, relay: { link: "numato", interlock: 0 }, uart: { ...st.uart, link: "serial" } };
  if (kit.id === "lab") return {
    ...base, psu: psu("keysight", "lan"),
    meter: { ...st.meter, link: "scanner", preset: "daq970", port: 5025, cmd: METER_PRESETS.daq970.cmd, map: map((i) => String(101 + i)), cal: {} },
  };
  if (kit.id === "bench") return {
    ...base, psu: psu("rigol", "lan"),
    meter: { ...st.meter, link: "dmm-mux", preset: "dmm", port: 5025, cmd: METER_PRESETS.dmm.cmd, map: map((i) => String(i)), cal: {} },
    // the mains contactor can't share a mux relay
    mains: st.mains.relay < measured.length ? { ...st.mains, relay: 15 } : st.mains,
  };
  return {
    ...base, psu: { ...psu("rigol", "serial"), baud: st.psu.baud ?? 9600 },
    meter: { ...st.meter, link: "numato", map: map((i) => String(i)), scale: 3.3 / 1023, cal: {} },
  };
}

/** Relay numbers used for two things at once. A relay step pressing a probe's relay role is one use. */
export function relayClashes(st: Station, seq: Sequence): string[] {
  const uses = new Map<number, { kind: "mux" | "mains" | "switch"; what: string }[]>();
  const add = (n: number, kind: "mux" | "mains" | "switch", what: string) => { if (Number.isFinite(n)) uses.set(n, [...(uses.get(n) ?? []), { kind, what }]); };
  if (st.meter.link === "dmm-mux") for (const [probe, ch] of Object.entries(st.meter.map)) if (ch !== "") add(parseInt(ch, 10), "mux", `the mux for ${probe}`);
  if (st.mains.link === "relay") add(st.mains.relay, "mains", "the AC mains contactor");
  for (const s of seq.steps) if (s.kind === "relay" && s.ch != null) add(s.ch, "switch", `the step "${s.name}"`);
  for (const [probe, role] of Object.entries(st.wiring ?? {})) if (role.startsWith("relay")) add(parseInt(role.slice(5), 10), "switch", `the relay role on ${probe}`);
  const out: string[] = [];
  for (const [n, u] of uses) {
    const kinds = new Set(u.map((x) => x.kind));
    if (kinds.size > 1 || u.filter((x) => x.kind === "mux").length > 1) out.push(`Relay ${n} is used for ${[...new Set(u.map((x) => x.what))].join(" and ")}.`);
  }
  return out;
}
