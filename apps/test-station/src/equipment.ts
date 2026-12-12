/** What a station needs, and what the app can drive today. Check prices and specs with the vendor. */
export interface Gear { role: string; pick: string; alt: string; why: string; driver: string }

export const GEAR: Gear[] = [
  {
    role: "Power supply, 3 outputs",
    pick: "Rigol DP832 (2 × 30 V / 3 A + 5 V / 3 A; USB, LAN, RS-232)",
    alt: "Siglent SPD3303X (LAN model, not the -E), Keysight E36313A",
    why: "Powers the board through the probes, limits current on a short, reads the supply current",
    driver: "SCPI presets for all three, over LAN (bridge) or serial",
  },
  {
    role: "Measurement: DAQ with a multiplexer",
    pick: "Keysight DAQ970A + DAQM901A (20-channel mux card)",
    alt: "Any LAN SCPI bench DMM (Siglent SDM3055, Keysight 34465A) switched to each probe by reed relays",
    why: "Measures every probe's voltage against the GND probe, in one box, isolated from earth",
    driver: "Scanner preset, or DMM + mux relays",
  },
  {
    role: "Relay board",
    pick: "Numato 8- or 16-channel USB relay module",
    alt: "Numato 4-channel reed relay module for low-level signal switching",
    why: "Switches loads, presses buttons, selects jumpers, reads the lid switch on a GPIO input",
    driver: "Web Serial, straight from the browser",
  },
  {
    role: "Board's UART",
    pick: "FTDI TTL-232R-3V3 cable (3.3 V logic)",
    alt: "An isolated USB-UART adapter: required if the board is mains-referenced",
    why: "Sends commands to the firmware and reads its replies",
    driver: "Web Serial, straight from the browser",
  },
  {
    role: "AC mains (boards that take it)",
    pick: "Isolation transformer + mains-rated contactor switched by the relay board, with RCD, fuse and e-stop",
    alt: "Programmable AC source (Chroma 61500 or ITECH IT7300 series) for set voltage, frequency and input power",
    why: "Powers the board from mains safely and lets the test turn it off",
    driver: "Relay channel, or SCPI AC source over LAN",
  },
  {
    role: "Safety interlock",
    pick: "Safety-rated lid switch wired in series with the contactor coil",
    alt: "A safety relay with two-channel monitoring, for higher-risk stations",
    why: "Mains can't be on with the lid open, whatever the software does. The app checks it too.",
    driver: "Read through a relay board GPIO input",
  },
  {
    role: "Serial numbers",
    pick: "USB barcode scanner (keyboard mode)",
    alt: "Type them",
    why: "Scans the label into the serial number field and starts the run",
    driver: "Works as a keyboard: nothing to set up",
  },
];
