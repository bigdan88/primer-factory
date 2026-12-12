# Test Station: run a board test from the browser

`apps/test-station` is step 2 after [Fixture Lab](fixture-lab.md). It loads the `fixture.json` Fixture Lab exports, builds a first test sequence from it, and runs that sequence on real instruments or a simulated bench. Run it with `npm run dev -w apps/test-station` (port 5182). Live: https://test-station-seven.vercel.app (the simulated bench works there as is; real instruments need Chrome or Edge on the station PC).

## Pages

| Page | What it's for |
|---|---|
| **Run** | Scan or type a serial number and press Enter: the sequence runs, each step shows its reading, limits and result, the console shows every command sent (→) and reply (←), and a big banner says PASS or FAIL with the first failure. **Abort** stops at once. On the simulated bench, pick a fault (1V8 low, a short on the supply, silent firmware) to show a failing board. |
| **Sequence** | Edit the steps: lid closed, power supply, supply current, wait, measure a probe, relay, AC mains, UART send/expect, operator check. Reorder, delete, add. Stop at the first failure, or run everything. Export/import as JSON. Saved per board in the browser. |
| **Wiring** | The interface board between the probes and the instruments: give each probe a role, see the pinout drawing (hover a net to follow it), the table for each connector, the wire list and every net. Export the pinout and wire list as CSV, the board as a KiCad netlist, the nets as JSON, or print it. |
| **Bench** | Pick how each instrument is reached, connect serial devices, set SCPI commands, wire each probe to a meter input, see the station diagram and the buying list. |

The side panel shows the fixture, each instrument's state (green connected, amber simulated, red not connected) and this session's runs with first-pass yield. **export CSV** writes one row per step per run.

## The interface board (Wiring page)

Each probe's receptacle is wired to a pad on the interface board, `P<fixture channel>`. The board takes each net to the connector its instrument plugs into:

| Connector | Part | Pins |
|---|---|---|
| J1 Measure | 2 × N IDC header (at least 2 × 10) | pin 2k−1 = the k-th measured probe (HI), pin 2k = its LO, on board ground. In meter-channel order. Ribbon cable to the DAQ mux card, the mux relays or the ADC module. |
| J2 Power | 6-way 5.08 mm terminal block | CH1+ CH1− CH2+ CH2− CH3+ CH3−. A channel is wired only if a probe has its role. The − terminals are joined, so the channels share the board's ground. |
| J3 UART | 1 × 6 header in the FTDI TTL-232R order | 1 GND, 2 CTS (open), 3 VCC (left open: don't power the board from the cable), 4 the cable's TXD to the board's RX, 5 the cable's RXD from the board's TX, 6 RTS (open). |
| J4 Relays | COM/NO pairs | only if a probe's role is "Relay to GND": closing relay n shorts that probe to ground (a button press). |
| J5 Lid switch | 2-way header | to the relay board's GPIO input and its ground, kept apart from the board's ground. |

**Roles** are guessed and then yours to change: GND nets are ground, nets named like a UART (`TX`, `RXD`, `UART_TX`) are UART, the probe whose rail matches the sequence's first supply voltage gets that channel (on the Elk Pi, TP7 on 5VA gets CH1), and the rest are measured. Every probe that isn't ground or unused is also measured on its meter channel, so the power probe is checked too.

**Checks:** a meter channel used twice, a probe with no meter channel, no ground probe, a single ground probe carrying both the supply return and the meter reference (its contact resistance then shows in every reading: add a second ground probe), a supply channel the sequence turns on with nothing wired to it, more than 1.5 A per power probe, measured or relay probes the sequence uses that aren't wired, and with the 3.3 V Numato ADC, a divider (nearest E24 values over 10 k) for every rail over 3 V.

**KiCad.** **KiCad netlist (.net)** writes the board as the S-expression netlist Eeschema exports (version "E"): a one-pin pad `P<n>` per probe and J1–J5, each with a footprint from KiCad's standard libraries (`TestPoint_THTPad_D2.0mm_Drill1.0mm`, `IDC-Header_2x10_P2.54mm_Vertical`, Phoenix MKDS 5.08 mm terminal blocks, 2.54 mm pin headers), and every net with its pins. In the PCB editor, **File → Import → Netlist…** loads it, ready to place and route. Footprint ids are stable, so importing a later export updates the same footprints. The footprint names are in `FOOTPRINTS` in `wiring.ts`, or change them in Pcbnew after import. It's a PCB netlist: Eeschema can't import one, so there's no schematic sheet. All ground probes join one board ground (named after the first ground probe's net). Two different rails on one supply channel is an error.

Wires inside the fixture: 22 AWG red for power, black for ground, 26 AWG blue for measurement, orange for UART, green for relays.

## Scaling and calibration

Every reading goes through a straight line per channel: **volts at the probe = raw × gain + offset**. Raw is what the scanner or DMM reads, or for the Numato ADC, counts × volts per count at the ADC pin (3.3/1023). A channel with no calibration uses the raw reading as it is.

- **Dividers.** With the 3.3 V ADC, the Wiring page suggests a divider for every rail that could go over 3 V and, with **Scale for these dividers**, sets each channel's gain to (Rt+Rb)/Rb. That ratio is kept as the channel's *expected* gain.
- **Calibration** (Bench page). Power the board with **Supply on** (it copies the sequence's first supply step), measure a probe's test point with a meter you trust, type that in, press **Read**, then **Add**. Save after one point to correct gain (offset kept), or add a second point at a different voltage to correct gain and offset. Points too close together, or a reading near 0 V, are refused.
- **Warnings:** a gain more than 10 % from the expected one (usually wiring, the wrong divider or a bad reference, not drift), or an offset over 50 mV (a ground loop, or a shared ground probe carrying supply current).
- **Records.** Each measured result notes the raw reading and the calibration used (`raw 3.532 V · cal ×0.9349 +0.000 V · 1-point at 3.300 V · 2026-12-11`), so the results CSV is traceable. The calibration table exports as CSV. Calibration is saved with the bench, per board, in this browser.
- **Reset** keeps a divider's ratio and drops the calibration.
- On sim, the fault **meter reads 7 % high on 3V3A** fails that rail until it's calibrated.

## The first sequence

Built from the fixture: lid closed, CH1 5 V with a 0.5 A limit, 500 ms settle, supply current 20–400 mA, then one measurement per non-ground probe. A net named like a rail (`3V3`, `1V8`, `5VA`, `12VA`, `VCC_3V3`) gets ±5 % limits; anything else is recorded without limits. Then three UART steps for a **made-up demo firmware** (`READY` at boot, `VER?`, `SELFTEST`), and power off. Replace the supply settings and the UART commands with your board's: the Elk Pi sample is a Raspberry Pi hat with no firmware of its own.

## Safety, in software

- After every run (pass, fail, instrument error or Abort) the station turns AC mains off, every supply output off, and opens every relay it closed. One dead instrument doesn't stop the others being switched off.
- AC mains won't switch on unless the lid reads closed, and while it's on the lid is checked before every step; opening it ends the run.
- An instrument error always stops the run.

**This is a second line of defence.** The lid switch must break the mains contactor's coil in hardware, the board must be fed through an isolation transformer and an RCD, and there must be an e-stop. A mains-referenced board also needs an isolated UART adapter and measurement inputs rated and isolated for it (the DAQ970A's are; a PC-grounded ADC is not).

## How it reaches instruments

| Link | Used for | How |
|---|---|---|
| Web Serial (Chrome, Edge) | the board's UART, Numato relay/GPIO/ADC modules, SCPI instruments with a serial port | **Connect…** on the Bench page picks the port. Nothing to install. |
| The bridge | SCPI over LAN (power supplies, DAQ, DMM, AC source) | A web page can't open raw sockets, so `npm run bridge -w apps/test-station` runs a small local server (Node, no dependencies) on `http://localhost:8765`. It keeps one socket per instrument and runs one command at a time on each. |
| Simulator | anything left on **sim** | A pretend board: rails come up when CH1 is 4.5–5.5 V with ≥ 0.15 A limit, firmware prints `READY` after 300 ms. |

**Bridge safety.** It listens on 127.0.0.1 only. It answers pages from localhost and the deployed Test Station (https://test-station-seven.vercel.app) only (add others with `--allow https://…`), so another website can't drive your mains switch. From the hosted site, Chrome and Edge also ask the user to allow **local network access** for the page before it may reach the bridge on localhost; if that was refused, re-allow it in the site settings, or run the app locally (`npm run dev -w apps/test-station`), where no permission is needed. It only connects to private addresses (10.x, 172.16–31.x, 192.168.x, 127.x; add hostnames with `--hosts`).

**SCPI templates.** Each power supply preset is a set of editable command templates (`{ch} {v} {i} {ONOFF}`, one command per line): Rigol DP800 (port 5555), Siglent SPD3303X (5025), Keysight E36300 (5025). The meter presets are a DAQ970A/34970A scanner (`MEAS:VOLT:DC? AUTO,DEF,(@{chan})`) and a plain DMM switched by mux relays (break before make). They come from each family's programming guide; check them against your model's manual before trusting a reading. **Numato** modules use their ASCII protocol: `relay on N` (relays 0–9 then A–V), `gpio read N` for the lid switch, `adc read N` (10-bit, 0–1023, scaled by V per count).

## What to buy

| For | Suggested | Or | Driven by |
|---|---|---|---|
| Power supply, 3 outputs | Rigol DP832 (2 × 30 V/3 A + 5 V/3 A; USB, LAN, RS-232) | Siglent SPD3303X (the LAN model, not -E), Keysight E36313A | SCPI preset, LAN or serial |
| Measurement | Keysight DAQ970A + DAQM901A 20-channel mux card | A LAN SCPI bench DMM (Siglent SDM3055, Keysight 34465A) switched to each probe by reed relays | scanner, or DMM + mux |
| Relay board | Numato 8- or 16-channel USB relay module | Numato 4-channel reed relay module for signal switching | Web Serial |
| Board's UART | FTDI TTL-232R-3V3 (3.3 V logic) | An isolated USB-UART: required for mains-referenced boards | Web Serial |
| AC mains | Isolation transformer + mains-rated contactor switched by a relay, with RCD, fuse and e-stop | A programmable AC source (Chroma 61500 or ITECH IT7300 series) to set voltage and frequency and read input power | relay channel, or SCPI over LAN |
| Interlock | Safety-rated lid switch in series with the contactor coil | A two-channel safety relay for higher-risk stations | read on a Numato GPIO |
| Serial numbers | USB barcode scanner (keyboard mode) | type them | nothing to set up |

Check specs and prices with the vendors. The station PC needs Chrome or Edge, plus Node for the bridge if any instrument is on LAN.

## Code

| File | Does |
|---|---|
| `src/model.ts` | fixture.json reader, the step and bench types, presets, `defaultSequence`, `nominal()` (rail voltage from a net name), the CSV report. |
| `src/bench.ts` | The `Bench` interface; `SerialLine` (Web Serial), SCPI over serial and over the bridge, the Numato protocol; `SimBench`; `realBench` (real instruments, sim for the rest). |
| `src/runner.ts` | `runSequence`: steps, limits, stop on failure, interlock, abort, and the safe-off at the end. |
| `src/App.tsx` | Run, Sequence and Bench pages, the station diagram. |
| `src/wiring.ts` | `defaultWiring` (roles from nets), `buildInterface` (pads, J1–J5, wires, checks), the pinout and wire list CSVs, the netlist, interface JSON and `kicadNetlist`. |
| `src/WiringPage.tsx` | The Wiring page and the pinout drawing. |
| `src/cal.ts` | `applyCal`, `fromPoints` (1- and 2-point), `dividerCal`, warnings, the calibration CSV. |
| `src/CalPanel.tsx` | The Calibration panel on the Bench page. |
| `src/equipment.ts` | The buying list. |
| `scripts/bridge.mjs` | The LAN bridge. |
| `scripts/make-sample.ts` | Regenerates `public/samples/elkpi-fixture.json` with Fixture Lab's own code. |

`npm run check:station -w apps/test-station` runs 42 checks. On the simulated bench: rail voltages from net names, a good board passes, each fault fails at the right step, Abort stops, and the supply is always switched off. On the interface board: guessed roles, J1–J3 pins, the open VCC, the single-ground warning, the netlist, and the errors for an unwired supply channel and a doubled meter channel, plus the divider for 12VA. The KiCad netlist is parsed back: balanced, version E, a footprint per pad and connector with unique ids, the same nets and GND nodes as the board, escaping, and the same output twice. It hasn't been opened in KiCad itself yet. Calibration: 1- and 2-point maths, refusing points too close together or a dead channel, divider gain, the expected-ratio warning, the five dividers on the ADC and their warnings clearing, and an uncalibrated channel that fails until a 1-point calibration makes it pass, with the raw reading in the result.

## Not tested on hardware yet

Everything above has run against the simulator, and the bridge against a fake SCPI instrument. No real power supply, DAQ, Numato module or UART adapter has been connected yet. Check each instrument's commands on the bench first, with nothing on the fixture.
