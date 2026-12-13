/**
 * The connection wizard's logic: which instruments there are, what to tell the person for
 * each way of connecting them, how to test a link without switching anything on, what a
 * failed test most likely means, and how a station's equipment is shared by every project.
 *
 * Pure (no DOM, no network), so the station checks run it in Node. ConnectWizard.tsx draws it.
 */
import type { FixtureFile, Station } from "./model";
import { PSU_PRESETS, METER_PRESETS, isGround } from "./model";

export type Role = "psu" | "meter" | "relay" | "uart";
export const ROLES: Role[] = ["psu", "meter", "relay", "uart"];
export const ROLE_NAME: Record<Role, string> = { psu: "Power supply", meter: "Meter", relay: "Relay board", uart: "Board UART" };

export type LinkKind = "sim" | "lan" | "serial";
export interface Choice { id: string; name: string; link: LinkKind; note: string }

/* ---------- what can be picked for each role ---------- */

/** Rigol's DP800 series has RS-232; the Siglent SPD3303X and Keysight E36300 have LAN and USB (USBTMC, which a browser can't open) but no RS-232. */
const PSU_SERIAL = new Set(["rigol"]);

export function choices(role: Role): Choice[] {
  const sim: Choice = { id: "sim", name: "Not yet: keep it simulated", link: "sim", note: "The station pretends; switch to the real one any time." };
  if (role === "psu") return [
    ...Object.entries(PSU_PRESETS).map(([k, p]): Choice => ({ id: `${k}:lan`, name: `${p.name} on the LAN`, link: "lan", note: `Ethernet to the station switch; SCPI on port ${p.port}, through the bridge.` })),
    ...Object.entries(PSU_PRESETS).filter(([k]) => PSU_SERIAL.has(k)).map(([k, p]): Choice => ({ id: `${k}:serial`, name: `${p.name} on RS-232`, link: "serial", note: "A USB to RS-232 adapter; no bridge needed." })),
    sim,
  ];
  if (role === "meter") return [
    { id: "daq970", name: METER_PRESETS.daq970.name, link: "lan", note: "One channel per probe on a DAQM901A card; LAN through the bridge." },
    { id: "dmm", name: "Bench DMM (e.g. Siglent SDM3045X) + mux relays", link: "lan", note: "LAN through the bridge; the relay board connects one probe at a time." },
    { id: "numato", name: "Numato USB GPIO module with analog inputs", link: "serial", note: "10-bit ADC on USB; dividers for anything over 3.3 V." },
    sim,
  ];
  if (role === "relay") return [
    { id: "numato", name: "Numato USB relay module", link: "serial", note: "Relays plus the lid switch on a GPIO input; USB, no bridge." },
    sim,
  ];
  return [
    { id: "serial", name: "USB-UART cable (e.g. FTDI TTL-232R-3V3)", link: "serial", note: "3.3 V logic to the fixture's J3." },
    { id: "sim", name: "Not yet: use the demo firmware", link: "sim", note: "A pretend board answers READY, VER? and SELFTEST." },
  ];
}

/** The choice the station is set to now. */
export function currentChoice(st: Station, role: Role): string {
  if (role === "psu") return st.psu.link === "sim" ? "sim" : `${st.psu.preset}:${st.psu.link}`;
  if (role === "meter") return st.meter.link === "sim" ? "sim" : st.meter.link === "numato" ? "numato" : st.meter.link === "scanner" ? "daq970" : "dmm";
  if (role === "relay") return st.relay.link === "sim" ? "sim" : "numato";
  return st.uart.link === "sim" ? "sim" : "serial";
}

/** The meter's channel for each measured probe, as each meter numbers them. */
export function meterMap(link: Station["meter"]["link"], fx: FixtureFile): Record<string, string> {
  const measured = fx.probes.filter((p) => !isGround(p.net));
  return Object.fromEntries(measured.map((p, i) => [p.name, link === "scanner" ? String(101 + i) : String(i)]));
}

/** Set the station to a choice. Keeps addresses and baud rates already typed. */
export function applyChoice(st: Station, role: Role, id: string, fx: FixtureFile): Station {
  if (role === "psu") {
    if (id === "sim") return { ...st, psu: { ...st.psu, link: "sim" } };
    const [preset, link] = id.split(":") as [string, "lan" | "serial"];
    const p = PSU_PRESETS[preset];
    return { ...st, psu: { ...st.psu, link, preset, port: p.port, set: p.set, out: p.out, measV: p.measV, measI: p.measI, gap: p.gap ?? 0, baud: st.psu.baud ?? 9600 } };
  }
  if (role === "meter") {
    if (id === "sim") return { ...st, meter: { ...st.meter, link: "sim" } };
    const link: Station["meter"]["link"] = id === "numato" ? "numato" : id === "daq970" ? "scanner" : "dmm-mux";
    const p = METER_PRESETS[id];
    const changed = link !== st.meter.link;
    return { ...st, meter: { ...st.meter, link, ...(p ? { preset: id, cmd: p.cmd, port: p.port } : {}), ...(changed ? { map: meterMap(link, fx), cal: {} } : {}) } };
  }
  if (role === "relay") return { ...st, relay: { ...st.relay, link: id === "sim" ? "sim" : "numato" } };
  return { ...st, uart: { ...st.uart, link: id === "sim" ? "sim" : "serial" } };
}

/** How the role is reached now. */
export function linkOf(st: Station, role: Role): LinkKind {
  if (role === "psu") return st.psu.link;
  if (role === "meter") return st.meter.link === "sim" ? "sim" : st.meter.link === "numato" ? "serial" : "lan";
  if (role === "relay") return st.relay.link === "sim" ? "sim" : "serial";
  return st.uart.link === "sim" ? "sim" : "serial";
}

/** Baud for a serial link. Numato modules are USB CDC devices: any baud works. */
export function baudOf(st: Station, role: Role): number {
  if (role === "psu") return st.psu.baud ?? 9600;
  if (role === "uart") return st.uart.baud;
  return 19200;
}

/* ---------- what to tell the person ---------- */

export interface Guide { steps: string[]; fields: ("host" | "port" | "baud" | "eol" | "lid")[] }

export function guide(st: Station, role: Role): Guide {
  const link = linkOf(st, role);
  const what = role === "psu" ? "supply" : role === "meter" ? "meter" : "instrument";
  if (link === "sim") return { steps: ["Nothing to connect. The station simulates it, so runs work for learning and demos. Come back when the real one is on the bench."], fields: [] };
  if (link === "lan") {
    const port = role === "psu" ? st.psu.port : st.meter.port;
    return {
      steps: [
        `Plug the ${what} into the station's Ethernet switch, the same switch as the Raspberry Pi.`,
        `On the ${what}'s front panel, open its LAN or I/O settings (the remote-control chapter of its manual) and read its IP address. Make the address static, or reserve it on the router, so it doesn't change after a power cut.`,
        "Check the Pi and the instrument are on the same network: the first three numbers of their addresses usually match, like 192.168.1.20 and 192.168.1.50.",
        `Type the address below. The port is ${port}, the SCPI socket port for this model; change it only if the manual says otherwise.`,
        "A web page can't open network sockets, so the bridge passes the commands on. Start it on the Pi from the repo folder: npm run bridge -w apps/test-station",
      ],
      fields: ["host", "port"],
    };
  }
  if (role === "psu") return {
    steps: [
      "Plug a USB to RS-232 adapter into the Pi (or its hub) and into the supply's RS-232 port.",
      "On the supply, find its RS-232 baud rate in the I/O settings and pick the same rate below.",
      "Press Connect and pick the adapter in the browser's list. It is usually named after its chip: FTDI, CH340 or Prolific.",
      "If the test gets no answer, check the cable type: the supply's manual says whether it needs a straight-through or a null-modem (crossover) cable.",
    ],
    fields: ["baud"],
  };
  if (role === "meter" || role === "relay") return {
    steps: [
      `Plug the Numato module into the Pi's USB hub.${role === "relay" ? " If the model needs a separate supply for its relay coils (its manual says), connect that too." : ""}`,
      "Press Connect and pick it in the browser's list (it shows as a USB serial device, often with Numato in the name).",
      ...(role === "relay" ? ["Wire the lid switch between the GPIO input below and GND, so the input reads 1 with the lid shut."] : []),
    ],
    fields: role === "relay" ? ["lid"] : [],
  };
  return {
    steps: [
      "Plug the USB-UART cable into the Pi's hub and its 6-pin end into the fixture's J3.",
      "Pick the baud rate and line ending the board's firmware uses.",
      "Press Connect and pick the cable in the browser's list (an FTDI cable shows as FT232R USB UART or similar).",
      "No board yet? Jumper the cable's TXD to RXD (pins 4 and 5 on the FTDI header): whatever you send comes straight back.",
    ],
    fields: ["baud", "eol"],
  };
}

/* ---------- testing a link without switching anything ---------- */

export interface Probe { cmd: string; what: string }

/** Read-only commands that prove the link: nothing here switches an output or a relay. */
export function testCommands(st: Station, role: Role): Probe[] {
  if (role === "psu") return [
    { cmd: "*IDN?", what: "Ask the supply who it is" },
    { cmd: st.psu.measV.replace(/\{ch\}/g, "1"), what: "Read CH1's voltage" },
  ];
  if (role === "meter") return [st.meter.link === "numato" ? { cmd: "ver", what: "Ask the module its firmware version" } : { cmd: "*IDN?", what: "Ask the meter who it is" }];
  if (role === "relay") return [
    { cmd: "ver", what: "Ask the module its firmware version" },
    { cmd: `gpio read ${st.relay.interlock}`, what: `Read the lid switch on GPIO ${st.relay.interlock}` },
  ];
  return [];
}

const FAMILY: Record<string, RegExp> = { rigol: /RIGOL/i, siglent: /SIGLENT/i, keysight: /KEYSIGHT|AGILENT/i, daq970: /KEYSIGHT|AGILENT/i };
const printable = (s: string) => /^[\x20-\x7e\t]*$/.test(s);

export interface Verdict { status: "pass" | "warn" | "fail"; detail: string; hints: string[] }

/** What the replies to testCommands say. */
export function judge(st: Station, role: Role, replies: string[]): Verdict {
  const [first = "", second = ""] = replies.map((r) => r.trim());
  if (!first) return { status: "fail", detail: "It connected but sent nothing back.", hints: diagnose(st, role, "timeout") };
  if (!printable(first)) return { status: "fail", detail: `The reply is garbled: "${first.slice(0, 40)}".`, hints: ["Garbled text almost always means the baud rate doesn't match: set the same rate on the instrument and here, then reconnect."] };
  if (role === "psu" || (role === "meter" && st.meter.link !== "numato")) {
    const fam = FAMILY[role === "psu" ? st.psu.preset : st.meter.preset];
    const model = role === "psu" ? PSU_PRESETS[st.psu.preset]?.name : METER_PRESETS[st.meter.preset]?.name;
    if (fam && !fam.test(first) && !/^SIMULATED/.test(first)) return { status: "warn", detail: `It answered "${first}", which isn't a ${model}.`, hints: ["The link works, but the commands are set for another model. Pick the model it named, or check the commands on the Bench page."] };
  }
  if (role === "psu") {
    const v = parseFloat(second);
    if (!isFinite(v)) return { status: "warn", detail: `${first}. The voltage query got "${second}".`, hints: ["The supply talks, but the measure command doesn't suit it. Check the measV command against its programming guide on the Bench page."] };
    return { status: "pass", detail: `${first}. CH1 reads ${v.toFixed(3)} V.`, hints: [] };
  }
  if (role === "relay") {
    const lid = second === "1" ? "shut" : second === "0" ? "open" : null;
    return lid ? { status: "pass", detail: `Firmware ${first}. The lid switch reads ${lid}.`, hints: [] }
      : { status: "warn", detail: `Firmware ${first}. The lid input read "${second}".`, hints: ["The module talks, but that GPIO number didn't give 0 or 1. Check the input number and that this model has GPIO inputs."] };
  }
  return { status: "pass", detail: role === "meter" && st.meter.link === "numato" ? `Firmware ${first}.` : first, hints: [] };
}

/** The likely causes of an error, most likely first, in plain words. */
export function diagnose(st: Station, role: WizKey, error: string): string[] {
  const link: LinkKind = role !== "mains" ? linkOf(st, role) : st.ac.clamp.link === "daq" || [st.mains.link, st.ac.clamp.link, st.ac.sense.link].includes("lan" as never) ? "lan" : "serial";
  // the AC side has up to three instruments: name the one in the error
  const host = role === "psu" ? st.psu.host : role === "mains" ? /\d+\.\d+\.\d+\.\d+/.exec(error)?.[0] ?? "the instrument" : st.meter.host;
  const e = error.toLowerCase();
  if (/can't reach the bridge/.test(e)) return [
    "The bridge isn't running. On the Pi, open a terminal in the repo folder and run: npm run bridge -w apps/test-station",
    `Check the bridge address on the Bench page (now ${st.bridge}).`,
    ...(/local network/.test(e) ? ["From the hosted site, the browser also has to allow this page to reach your local network: site settings → Local network access."] : []),
  ];
  if (/origin .* not allowed/.test(e)) return ["The bridge refused this page. Start it with --allow and this page's address, or open the station from localhost."];
  if (/isn't a private address/.test(e)) return [`${host} isn't a local network address, so the bridge won't send to it. Use the instrument's local address (10.x, 172.16–31.x or 192.168.x), or start the bridge with --hosts ${host}.`];
  if (/econnrefused/.test(e)) return [
    "The instrument is there but refused the connection on that port.",
    "Check the port number: Rigol supplies use 5555, Siglent and Keysight 5025.",
    "Check the instrument's LAN settings allow socket (raw SCPI) connections, and that no other program is connected to it.",
  ];
  if (/no answer from|ehostunreach|enetunreach|etimedout/.test(e)) return [
    `Nothing answered at ${host}. Check the address is typed exactly as the instrument shows it.`,
    "Check the Ethernet cable: the switch's port light should be on.",
    "Check the Pi and the instrument are on the same network (the first three numbers of their addresses match).",
    "Check the instrument's LAN is enabled and has an address (DHCP may still be waiting).",
  ];
  if (/isn't connected/.test(e)) return ["Press Connect and pick the device in the browser's list first."];
  if (/timeout/.test(e)) return link === "lan" ? [
    "The instrument accepted the connection but didn't answer the command.",
    "Check the model picked here is the one on the bench: another family may not understand the commands.",
    "Some instruments allow one remote connection at a time: close any other program talking to it.",
  ] : role === "psu" ? [
    "Nothing came back on the serial port. Check the baud rate matches the supply's RS-232 setting, then reconnect.",
    "Check you picked the right adapter in the browser's list.",
    "Try the other cable type: straight-through or null-modem (the supply's manual says which).",
    "Check the supply's remote interface is set to RS-232.",
  ] : [
    "Nothing came back. Check you picked the right device in the browser's list.",
    "Unplug it, plug it back in, then connect again.",
  ];
  if (/not a number/.test(e)) return ["It answered, but not with a number: check the measure command for this model on the Bench page."];
  return [`Unexpected error: ${error}`];
}

/* ---------- one station, many projects ---------- */

/** The parts of the bench that belong to the station, not to a project's fixture. */
export function shareEquipment(from: Station, to: Station, fx: FixtureFile): Station {
  const meterChanged = from.meter.link !== to.meter.link;
  return {
    ...to,
    psu: { ...from.psu },
    meter: { ...to.meter, link: from.meter.link, host: from.meter.host, port: from.meter.port, preset: from.meter.preset, cmd: from.meter.cmd, scale: from.meter.scale, ...(meterChanged ? { map: meterMap(from.meter.link, fx), cal: {} } : {}) },
    relay: { ...from.relay },
    uart: { ...from.uart },
    mains: { ...to.mains, link: from.mains.link, host: from.mains.host, port: from.mains.port, volts: from.mains.volts, on: from.mains.on, off: from.mains.off },
    ac: { clamp: { ...from.ac.clamp }, sense: { ...from.ac.sense } },
    bridge: from.bridge,
    kit: from.kit,
  };
}

/* ---------- reconnecting serial devices after a reload ---------- */

export interface PortId { usbVendorId?: number; usbProductId?: number }
const same = (a: PortId, b: PortId) => a.usbVendorId != null && a.usbVendorId === b.usbVendorId && a.usbProductId === b.usbProductId;

/**
 * Which already-allowed port goes to which role, from the USB ids saved when each was
 * connected. A role is matched only when exactly one port fits and no other role wants the
 * same kind of device: two identical FTDI adapters can't be told apart, so those wait for a click.
 */
export function matchPorts(wanted: Role[], saved: Partial<Record<Role, PortId>>, ports: PortId[]): Partial<Record<Role, number>> {
  const out: Partial<Record<Role, number>> = {};
  for (const r of wanted) {
    const id = saved[r];
    if (!id) continue;
    const rivals = wanted.filter((o) => o !== r && saved[o] && same(saved[o]!, id));
    const fits = ports.map((p, i) => (same(p, id) ? i : -1)).filter((i) => i >= 0);
    if (fits.length === 1 && rivals.length === 0) out[r] = fits[0];
  }
  return out;
}

/** The roles whose link is a serial port, given the station's settings. */
export const serialRoles = (st: Station): Role[] => ROLES.filter((r) => linkOf(st, r) === "serial");

/* ---------- AC mains: the switch, the current clamp, voltage detection ---------- */

/** The wizard's steps: the four instruments, then the mains side. */
export type WizKey = Role | "mains";
export const AC_NAME = "AC mains";

type Opt<T extends string> = { id: T; name: string; note: string };
export const MAINS_SWITCH: Opt<Station["mains"]["link"]>[] = [
  { id: "none", name: "Not used", note: "Boards powered from the supply only." },
  { id: "relay", name: "Contactor on a relay", note: "The relay board drives a mains-rated contactor's coil, in series with the lid switch." },
  { id: "lan", name: "Programmable AC source", note: "Sets the voltage and switches the output; LAN through the bridge." },
  { id: "sim", name: "Not yet: simulate it", note: "Mains steps run against a pretend board." },
];
export const CLAMP_LINKS: Opt<Station["ac"]["clamp"]["link"]>[] = [
  { id: "none", name: "No clamp", note: "No mains current readings." },
  { id: "daq", name: "Clamp into a spare DAQ channel", note: "The clamp's mV/A output, read as AC volts by the DAQ scanner." },
  { id: "lan", name: "Clamp into a DMM or power meter", note: "Its own instrument on the LAN, through the bridge." },
  { id: "sim", name: "Not yet: simulate it", note: "Reads what a pretend board draws." },
];
export const SENSE_LINKS: Opt<Station["ac"]["sense"]["link"]>[] = [
  { id: "none", name: "No detection", note: "The station can't tell whether mains is really live." },
  { id: "gpio", name: "AC-present module on a GPIO input", note: "Live or dead, on the relay board's input. No voltage reading." },
  { id: "lan", name: "Mains-rated meter on the LAN", note: "Live or dead from its V rms reading, through the bridge." },
  { id: "sim", name: "Not yet: simulate it", note: "Follows the simulated switch." },
];

/** Anything real on the mains side? */
export const acReal = (st: Station) => [st.mains.link, st.ac.clamp.link, st.ac.sense.link].some((l) => l !== "none" && l !== "sim");
export const acUsed = (st: Station) => [st.mains.link, st.ac.clamp.link, st.ac.sense.link].some((l) => l !== "none");

/** What to do for the mains side, as set now. */
export function acGuide(st: Station): string[] {
  const out: string[] = [];
  if (st.mains.link === "relay") out.push(
    `Wire relay ${st.mains.relay}'s contacts to the contactor's coil, in series with the lid switch, so the lid cuts the coil even if the software doesn't. The contactor's contacts switch the board's mains, after the isolation transformer, RCD and fuse.`,
    "The relay board is checked on its own step; the bring-up checks click this relay with nothing on the contactor's contacts.",
  );
  if (st.mains.link === "lan") out.push("Plug the AC source into the station switch and type its address on the Bench page (its SCPI port is in the manual). Check its on and off commands there against the programming guide.");
  if (st.ac.clamp.link === "daq") out.push(
    "Use a clamp with a voltage output (mV per A, often a BNC lead). Wire its output to a spare DAQ channel: not one a probe uses.",
    "Clamp it round the live conductor only, after the contactor. Round the whole cord, live and neutral cancel and it reads zero.",
    "Set A per V from the clamp's range: a 10 mV/A range is 100 A per V.",
  );
  if (st.ac.clamp.link === "lan") out.push(
    "Plug the DMM or power meter into the station switch and type its address below.",
    "DMM: wire the clamp's output to its volts input, query MEAS:VOLT:AC?, A per V from the clamp's range. Power meter that measures amps itself: its current query, A per V = 1.",
    "Clamp the live conductor only, after the contactor.",
  );
  if (st.ac.sense.link === "gpio") out.push(
    "Fit an AC-present input module rated for your mains voltage across live and neutral on the board's side of the contactor, inside an enclosure.",
    `Wire its isolated output to relay-board GPIO ${st.ac.sense.gpio} so the input reads 1 when mains is live. Check the output suits the board's logic input; most need a pull-up or pull-down resistor.`,
  );
  if (st.ac.sense.link === "lan") out.push(
    "Use a meter rated for mains (CAT II 300 V or better), with fused, rated leads, across live and neutral on the board's side of the contactor.",
    "Type its address below. Readings under the 'dead below' voltage count as off.",
  );
  if ([st.ac.clamp.link, st.ac.sense.link, st.mains.link].includes("lan" as never) || st.ac.clamp.link === "daq") out.push("These go through the bridge: start it on the Pi with npm run bridge -w apps/test-station");
  return out;
}

/** What the read-only mains test says. Nothing is switched: AC is expected off. */
export function judgeAc(st: Station, r: { amps?: number; sense?: { live: boolean; volts?: number } | null; id?: string }): Verdict {
  const parts: string[] = [], hints: string[] = [];
  let status: Verdict["status"] = "pass";
  if (r.id) parts.push(r.id + ".");
  if (r.sense) {
    parts.push(`Detection reads ${r.sense.live ? "LIVE" : "dead"}${r.sense.volts != null ? ` (${r.sense.volts.toFixed(1)} V)` : ""}.`);
    if (r.sense.live) { status = "warn"; hints.push("Mains reads live, and nothing here switched it on. If it should be off, don't touch the fixture: isolate the station and check the contactor. Otherwise check the dead-below voltage or the module's wiring (reads 1 when live)."); }
  }
  if (r.amps != null) {
    parts.push(`The clamp reads ${(r.amps * 1000).toFixed(1)} mA.`);
    if (r.amps > 0.05 && !r.sense?.live) { status = "warn"; hints.push("That's a lot with AC off: zero the clamp, check A per V matches its range, and that it's round the board's live conductor only."); }
  }
  if (!parts.length) parts.push("Nothing to read: no clamp or detection is set up.");
  return { status, detail: parts.join(" "), hints };
}
