/** Hover explanations (data-tip) for the controls that need one. Kept here so the wording stays consistent. */
import type { View } from "./Lab";

export const NAV_TIPS: Record<View, string> = {
  project: "Pick or create the product you're testing, and set its build (PB1… MP) and board version. Every run records them.",
  sequence: "The steps run on every board: power, measure, talk UART, switch relays and AC. Limits decide pass or fail.",
  wiring: "The interface board between the fixture's probes and the instruments: roles, pinout, wire list, KiCad netlist.",
  bench: "Which instruments the station uses and how it reaches them (simulated, LAN through the bridge, or USB serial), plus calibration.",
  bringup: "Prove each instrument works, with no board on the fixture, before testing real boards.",
  run: "Test boards: scan or type a serial number, press Enter, read PASS or FAIL.",
  history: "Every stored run: yield, why boards fail, measurement spread and Cpk, CSV exports.",
};

export const TIP = {
  tour: "Take the guided tour of the station, page by page. Shortcut: ?",
  setup: "What's left before testing real boards. Click a step to go there.",
  projectSelect: "Switch project: its fixture, sequence, bench settings and history come with it.",
  replaceFixture: "Load a new fixture.json from Fixture Lab into this project. The sequence is kept; check the Wiring page if probes changed.",

  serial: "Type or scan the board's serial number, then press Enter to start. A USB barcode scanner works as is.",
  lot: "Optional batch or lot code, stored with each run so History can filter by it.",
  start: "Runs the whole sequence on the board in the fixture. Enter in the serial box does the same.",
  abort: "Stops at once. The station then turns AC and supplies off and opens every relay.",
  simFaults: "Makes the simulated board misbehave, to show what a failure looks like. Only on the simulated bench.",
  fault: {
    none: "A board that passes every step.",
    rail: "The 1V8 rail reads 16 % low, so its measure step fails.",
    current: "A short on the supply: the current sits at the limit and the board never powers up.",
    uart: "The firmware never answers, so the UART steps fail.",
    gain: "The meter reads 7 % high on the 3V3A probe. The board is fine; Bring-up's loopback check finds the error.",
    welded: "The mains contactor welds shut: once AC has been on, it stays live after switching off. Needs voltage detection; the run stops with a danger warning.",
  } as Record<string, string>,
  seqVersion: "Sequence version: a fingerprint of the steps and limits. It changes whenever one of them changes, and every run stores it.",

  exportSeq: "Save this sequence as a JSON file, to back it up or load it on another station.",
  importSeq: "Load a sequence JSON exported from this page. It replaces the current one.",
  rebuild: "Replace the sequence with a fresh one built from the fixture: power, current, one measure per probe, UART checks.",
  stopOnFail: "On: the run stops at the first failing step (faster, and safer for a shorted board). Off: every step runs, so the report shows everything that's wrong.",
  limits: "Pass limits. Leave both empty to record the reading without judging it.",
  send: "The line sent to the board. Leave it empty to just listen, for example for a boot message.",
  expect: "A regular expression the reply must match. ^VER \\d+ matches a line starting with VER and a number.",
  within: "How long to wait for a matching reply before the step fails.",

  psuGap: "Waits this long after each command. Some supplies drop commands sent back to back.",
  scpi: "The SCPI commands sent to the supply. {ch}, {v}, {i} and {ONOFF} are filled in. Check them against your instrument's manual.",
  meterCmd: "The SCPI query that reads one channel. {chan} is replaced by the probe's scanner channel.",
  vPerCount: "Volts per ADC count at the module's pin: 3.3 / 1023 for a 10-bit ADC on 3.3 V. Dividers are handled by calibration.",
  lidInput: "The relay board's GPIO input wired to the lid switch. It must read 1 when the lid is shut.",
  bridge: "A small program on the station PC that lets the browser reach LAN instruments. Start it with npm run bridge -w apps/test-station.",
  probeMap: "Which meter input each probe is wired to: a scanner channel, a mux relay, or an ADC input.",

  guessRoles: "Throw away your role changes and guess each probe's role again from its net name.",
  scaleDividers: "Set each divided channel's calibration to the divider's ratio, so readings come out in real volts.",
  kicad: "The interface board as a KiCad PCB netlist. In the PCB editor: File → Import → Netlist.",
  interfaceJson: "Every net and what it connects, as JSON, for scripts or other tools.",

  useKit: "Fill in the Bench page for this kit: links, models and the meter map. Calibration is cleared. You still enter IP addresses.",
  runAll: "Runs every check in order. It asks before anything you need to wire or watch, and leaves the bench safe after each check.",
  loopChannel: "The meter input the loopback check measures. Wire the supply's CH1+ to this probe's pin on J1 when it asks.",
  saveLoopCal: "Use the loopback's two readings as this channel's calibration (gain and offset).",
  report: "Download the bring-up results as Markdown, with each instrument's reply.",

  calSupply: "Turns the supply on with the sequence's first power step, so you can read real voltages for calibration.",
  calAdd: "Add this reading as a calibration point, with the true value you measured with a trusted meter.",

  fpy: "Boards that passed on their first run, out of all boards. Retests don't count.",
  finalYield: "Boards whose latest run passed, out of all boards, after retests.",
  includeSim: "Include runs made on the simulated bench. Turn off to see real boards only.",
  demoBatch: "Stores 20 simulated boards, some with faults, retesting each failure once. They're marked as simulated.",
  cpk: "Process capability: distance from the mean to the nearer limit, in units of 3 standard deviations. 1.33 or more is usually wanted.",
  statsCsv: "Mean, standard deviation, min, max and Cpk for every measured step.",

  mask: "The label pattern: # a digit, @ a letter, * any character, anything else must match as is. Empty accepts any label.",
  autoStart: "Arms the station on a scan and starts when the lid closes. The lid must open between boards, so a board can't be tested twice by accident.",
  lock: "Shows only the operator screen until someone enters the engineer PIN.",
  nextBuild: "Switch to the usual next build. Press Save to keep it.",
  duplicate: "A new project with this one's fixture, sequence, bench and operator settings. History isn't copied.",
  mainsSwitch: "How AC mains reaches the board: a contactor on a relay (cut by the lid switch in hardware), or a programmable AC source over LAN.",
  mainsVolts: "Your mains voltage, e.g. 120 or 230. The AC source is set to it; the simulator uses it.",
  clamp: "A current clamp around the live conductor feeding the board. Use one with a voltage output (mV per A, often a BNC): it goes to a spare DAQ channel, or to a DMM or power meter on the LAN.",
  clampCmd: "The query that returns the clamp's reading. A DAQ or DMM reads its output as AC volts. A power meter that measures amps itself: its current query, with A per V set to 1. {chan} is the DAQ channel.",
  aPerV: "Amps per volt of the clamp's output: 100 for a 10 mV/A clamp, 1000 for 1 mV/A. Set 1 if the instrument already reads amps. Use the range the clamp is switched to.",
  sense: "Tells the station whether mains is really live at the board. An AC-present input module gives yes or no on a relay-board input; a mains-rated meter on the LAN also gives the voltage.",
  deadBelow: "Readings under this count as mains off. Well above the meter's noise and well below your mains voltage: 30 V is usual.",
  acLimits: "V rms limits while mains is live, for a sensor that measures volts. Empty: just check it's live.",
  wizard: "Step by step for each instrument: what to plug in, what to type, and a read-only test that the Pi and the instrument are talking. Nothing is switched on.",
} as const;
