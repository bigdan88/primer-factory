# Test Station: run a board test from the browser

`apps/test-station` is step 2 after [Fixture Lab](fixture-lab.md). It loads the `fixture.json` Fixture Lab exports, builds a first test sequence from it, and runs that sequence on real instruments or a simulated bench. Run it with `npm run dev -w apps/test-station` (port 5182). Live: https://test-station-seven.vercel.app (the simulated bench works there as is; real instruments need Chrome or Edge on the station PC).

## Hardware to buy

[../playbook/station-hardware.md](../playbook/station-hardware.md) is the shopping list for a station shared by many projects: the three kits, a Raspberry Pi 5 as the station computer, a starting stock of fixture parts, the per-project fixture, station-side wiring, mains safety, storage and tools.

## Getting around

- **Connection wizard** (Bench page, or *Connect instruments* under the Setup checklist): one instrument at a time. Start from a kit or pick each one; it says what to plug in, where to find the IP address, which port, how to start the bridge, which baud and cable, then tests the link with **read-only** commands (`*IDN?` and a CH1 voltage readback for the supply, `*IDN?` or `ver` for the meter, `ver` and the lid GPIO for the relay board, send-and-listen for the UART, and for **AC mains** the clamp and detection read with AC off). Nothing is switched on: the Bring-up checks do that, asking first. A failure comes with its likely causes in plain words (bridge not running, wrong port, nothing at that address, baud mismatch, wrong model). Results are saved per project (`ts.conn.<id>`), and a failed one makes the Bench step warn. **Use this equipment for every project** copies the instruments, addresses, ports and baud rates to the other projects, keeping each one's probe wiring and calibration. Serial devices reconnect after a reload when the browser already allowed them and their USB ids (saved in `ts.ports`) tell them apart; two identical adapters wait for a click. Logic in `connect.ts`, screen in `ConnectWizard.tsx`.

- **Pages run left to right in setup order:** Project, Sequence, Wiring, Bench, Bring-up, then Run and History. A blue dot on a page means something there is still to do, an amber one that something needs attention. Hovering a page says what it's for and where it stands.
- **The Setup checklist** in the side panel follows the same steps (`setupFlow` in `workflow.ts`): ✓ done, **!** needs attention, a number for still to do, **~** simulated. Click a step to go there. Project wants a board version; Sequence warns if nothing can fail; Wiring counts errors; Bench names serial devices that aren't connected and warns if some parts are still simulated; Bring-up wants its checks run (optional on the simulator); Run is ready when nothing above blocks it. A sequence that can't fail warns but doesn't block.
- **A next-step bar** at the bottom of each setup page goes to the next page, and to the first unfinished step if that's somewhere else.
- **The Run page warns before a run** when the bench settings use a serial device that isn't connected, with a button to the Bench page.
- **Tour** (header) replays a 14-step guided tour that switches pages as it goes; so do **Replay the tour** under the Setup checklist and the **?** key (not while typing in a box). Exit with ×, Exit tour, Escape or a click outside the card; the dots jump to a step. It opens by itself on the first visit (`ts.tour.seen`), never in operator mode.
- **Hover explanations** on the controls that need one: the simulated faults, limits, UART patterns, SCPI templates, the bridge, kits, yield, Cpk, the label mask and more. The wording lives in `tips.ts`. A small **?** marks labels with one. Keyboard users get them with Tab. See [help.md](help.md) for the kit components.

## Pages

| Page | What it's for |
|---|---|
| **Project** | Create, open, duplicate and delete projects, and set the build and board version being tested. See below. |
| **Run** | Scan or type a serial number and press Enter: the sequence runs, each step shows its reading, limits and result, the console shows every command sent (→) and reply (←), and a big banner says PASS or FAIL with the first failure. **Abort** stops at once. On the simulated bench, pick a fault (1V8 low, a short on the supply, silent firmware) to show a failing board. |
| **Sequence** | Edit the steps: lid closed, power supply, supply current, wait, measure a probe, relay, AC mains, mains current (clamp, A rms), mains voltage (expect live or dead, with V rms limits when the sensor measures volts), UART send/expect, operator check. Reorder, delete, add. Stop at the first failure, or run everything. Export/import as JSON. Saved per board in the browser. |
| **Wiring** | The interface board between the probes and the instruments: give each probe a role, see the pinout drawing (hover a net to follow it), the table for each connector, the wire list and every net. Export the pinout and wire list as CSV, the board as a KiCad netlist, the nets as JSON, or print it. |
| **Operator mode** | A locked screen for the production line, set up and entered from the bottom of the Run page. See below. |
| **Bench** | Pick how each instrument is reached, connect serial devices, set SCPI commands, wire each probe to a meter input, see the station diagram and the buying list. |

The side panel shows the open project (switch it there), its build and version, its fixture, each instrument's state (green connected, amber simulated, red not connected) and this session's runs with first-pass yield. **export CSV** writes one row per step per run.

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

## Projects, builds and board versions

A **project** is one product the station tests. Each has its own fixture, sequence, bench settings, operator settings, bring-up results and run history; switching projects (the side panel's list, or **Open** on the Project page) swaps all of them. The engineer PIN and the session's lot are shared by the station.

- **Build**, in order: PB (numbered: PB1, PB2…), FOT, EB, PP, MB, MP. The other stages take an optional number too (EB1, EB2). The Project page offers the usual next build as a button (PB2 → PB3 or FOT).
- **Board version**: free text, as the team writes it (PCB revision, hardware version, BOM variant).
- **Every run records both**, and runs already stored keep the ones they were tested with. The results CSV has *build* and *board version* columns. History gets **Build** and **Version** filters once there's more than one, a **Yield by build** table, and a Build column in the run list. The Project page lists the builds and versions tested so far. The operator screen shows the build and version but can't change them.
- **New project**: a name (unique), build, version, and the fixture: the open project's, a fixture.json from Fixture Lab, or the sample. It can start from the open project's sequence, bench and operator settings. **Duplicate** does the same with a copied name.
- **Replace fixture.json** in the side panel changes the open project's fixture and keeps its sequence; check the Wiring page if probes changed.
- **Delete** (not the open project, and never the last one) removes its settings and its stored runs, after a confirm that says how many runs go. Export History's CSV first to keep them.
- **Older data.** On the first visit after projects arrived, the station makes one project named after the sample board, with the board's name as its id. Settings and runs stored under that board name before projects (all keyed by it) belong to it, with no copying. Those runs show as "no build".

Projects live in this browser's localStorage (`ts.projects`, open one in `ts.project`); each project's settings are under `ts.seq.<id>`, `ts.bench.<id>`, `ts.op.<id>`, `ts.bringup.<id>`.

## Operator mode

The engineer sets it up at the bottom of the Run page, then presses **Lock to operator screen**. The header's page buttons disappear, and only the operator screen shows until someone enters the engineer PIN (**Engineer…**). Reloading the page keeps it locked.

- **Scan.** A USB barcode scanner types like a keyboard and ends with Enter, so it needs no setup. The scan box keeps the focus. A **label mask** refuses wrong labels before anything is powered: `#` a digit, `@` a letter, `*` any one character, anything else literal (`EP-######`). A label with a space is always refused. **Try a label** on the setup panel shows what a scan would do.
- **Start.** With **start when the lid closes** on (the default), a scan arms the station and closing the lid starts the run. The lid must have been open since the last run, so a board can't be tested twice without being handled, and a lid that stays shut never starts a second run. With it off, the scan starts the run at once. While armed, **Wrong board? Cancel** disarms.
- **The lid** is read from the relay board's lid-switch input every 400 ms while the station is idle, and never during a run, when the run owns the relay board. If the read fails, the screen says so. On a simulated relay board, an **Open the lid / Close the lid** button stands in for it.
- **Result.** A full-screen PASS, FAIL or STOPPED with the serial. A FAIL says what failed in plain words (`explain` in `operator.ts`): a reading with the allowed range and whether it was too low or too high, the command the firmware didn't answer, an open lid. An instrument error is labelled as a station fault rather than a board fault, so a good board isn't scrapped for a station problem. Scanning a board that has run before shows how many times and the last result.
- **Lot.** Optional, or required before scanning (**the operator must fill in a lot first**).
- **Full screen** uses the browser's full-screen mode. Kiosk setups can also start Chrome with `--kiosk`.

**The PIN** is 4–8 digits, stored as a SHA-256 hash in the browser. It stops accidental changes; it isn't security, because anyone with the browser's developer tools can clear it. If the PIN is forgotten, clearing the site's data removes it, along with the stored settings and history, so export the CSVs first.

**Sequence version.** Every run stores a 6-character fingerprint of the sequence (`seqVersion`): its steps, settings, limits and order, but not the internal step ids. Any change to a limit gives a new version. The Run page and the operator screen show it, the results CSV has a column for it, and History gets a **Sequence** filter once there's more than one version, so yield before and after a limit change can be compared.

## Run history (History page)

Every run is stored in this browser's IndexedDB, per board, with its serial, an optional **lot** (typed on the Run page next to the serial), the sequence name, and whether any part of the bench was simulated. Each measurement is stored as a number with its limits.

- **Filters:** today, 7 days, 30 days or all; lot; simulated runs on or off; serial contains.
- **Tiles:** runs (pass, fail, aborted), boards and retests, **first-pass yield** (boards whose first completed run passed), **final yield** (boards whose latest completed run passed), median test time. Aborted runs are counted but don't decide a board's yield. A run with no serial counts as its own board.
- **Runs per day:** pass and fail per day, empty days shown.
- **Why boards failed:** a Pareto of the first failing step of each failed run.
- **Measurement spread:** a histogram of every reading of one step with its limits, and n, mean, standard deviation, min, max, fails and **Cpk** (distance from the mean to the nearer limit over 3σ; ≥ 1.33 capable, 1–1.33 marginal, under 1 not capable). Simulated boards have made-up noise, so their Cpk says nothing about real ones.
- **Runs:** the latest 300, click one for every step's result. Exports: results CSV (with lot and a simulated column) and a per-step statistics CSV.
- **Demo batch** (when the whole bench is on sim): 20 simulated boards with random faults; failures are reworked and retested once. Stored as lot `DEMO-<date>` and marked simulated.
- **Delete** simulated runs or all runs for the board, after a confirmation.

History lives in one browser on one PC: export the CSVs to keep or share it. The sidebar's figure is now labelled as this session's pass rate, which isn't the same as first-pass yield once boards are retested.

## Hardware kits and bring-up (Bring-up page)

**Pick a kit.** Three builds the app drives today. Picking one sets the Bench page's links, presets and meter map, and clears calibration. You still set the instruments' addresses and connect the USB parts.

| Kit | Supply | Meter | Relays, lid | Good for | Watch |
|---|---|---|---|---|---|
| **Lab** ($$$) | Keysight E36313A, LAN | Keysight DAQ970A + DAQM901A, LAN (channels 101…) | Numato 8-ch USB relay | Isolated 6½-digit readings, fast scans | Cost; needs the bridge |
| **Bench** ($$) | Rigol DP832, LAN (port 5555) | Siglent SDM3045X, LAN, switched by relays 0–8 | Numato 16-ch USB relay | Instruments many labs own | Slower; relays 0–8 taken by the mux; needs the bridge |
| **USB** ($) | Rigol DP832 on RS-232 (USB adapter) | Numato USB GPIO module ADC inputs, with dividers | Numato 8-ch USB relay | Cheapest; no bridge, runs from the hosted page | 10-bit, not isolated, calibrate each channel |

All three use an FTDI TTL-232R-3V3 cable for the board's UART. The Bench kit moves an AC mains contactor off the mux relays (to 15).

**Bring it up**, with no board on the fixture. Each check asks before anything you wire or watch, keeps the supply at a few volts with a 20–50 mA limit, never turns AC mains on, and makes the bench safe when it finishes:

| Check | What it proves |
|---|---|
| Bench settings | No relay used twice (mux, contactor, sequence steps, relay roles), every measured probe has a meter input, the clamp isn't on a probe's DAQ channel, detection isn't on the lid's input, the bridge answers. Warns about parts left on sim. |
| Supply answers | `*IDN?` replies, and from the family the commands are set for. |
| Outputs switch off | CH1 reads under 0.2 V with the outputs off. |
| 1 V out, read back | CH1 at 1 V / 50 mA with nothing connected reads 0.95–1.05 V and under 5 mA. |
| Meter answers | `*IDN?` (DAQ, DMM) or `ver` (Numato). |
| Loopback | You wire PSU CH1 + to one probe's J1 pin. Two supply voltages (1 V and 5 V; on the ADC, 15 % and 75 % of its range including any divider, never over 12 V) are read on that channel against the supply's readback. Within 2 % of the expected gain passes, within 10 % warns, more fails (wrong channel, range or divider). Its 2-point result can be saved as that channel's calibration: good enough to catch wiring, but calibrate against a better meter for accuracy. |
| Each relay clicks | Every relay in use, one at a time; you confirm each. |
| Lid switch | Reads open with the lid open and closed with it closed; tells you if it's stuck or backwards. |
| AC mains, with AC off | Switches AC off (never on), then detection must read dead and the clamp under 50 mA. Live fails with a warning not to touch the fixture; a clamp reading warns to zero it and check A per V. Skipped without a clamp or detection. |
| UART loopback | A jumper from J3 pin 4 to pin 5: a random line sent comes back. |

Results are kept per board in this browser, and export as a Markdown report with each instrument's reply. Then run the full sequence on a known-good board, and calibrate.

**Supply settings for real links:** a **gap** after each command (the Siglent preset uses 100 ms: users report SPD3303X units dropping commands sent back to back), and the RS-232 **baud**, which must match the supply's own setting.

**What's verified.** The bring-up checks run on the simulator in `npm run check:station`. The LAN path (browser → bridge → instrument) was run against a fake DP832 on this PC: identify, outputs off and 1 V out all pass. Nothing has run on real instruments yet. Command forms are from each family's programming guide; Rigol's port 5555 is reported by owners rather than found in Rigol's manual, so the Supply answers check is how you confirm it.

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
- With **voltage detection** set up, every AC switch is read back 250 ms later: AC on must read live (or the step fails: fuse, RCD, e-stop, contactor), AC off must read dead (or the run stops with an error). After a run that used mains, and after the bench is made safe, the station reads it once more; still live is recorded as "Mains off after the run" and logged as a danger: a welded contactor. The simulator's **mains contactor welded** fault shows it.

**This is a second line of defence.** The lid switch must break the mains contactor's coil in hardware, the board must be fed through an isolation transformer and an RCD, and there must be an e-stop. A mains-referenced board also needs an isolated UART adapter and measurement inputs rated and isolated for it (the DAQ970A's are; a PC-grounded ADC is not).

## AC mains: switching, current clamp, voltage detection

The Bench page's AC mains panel has three independent parts, each optional:

| Part | Options | Notes |
|---|---|---|
| Switch | contactor on a relay, programmable AC source (bridge), sim | The lid cuts the contactor coil in hardware. |
| Current clamp | a spare DAQ channel, a DMM or power meter on the LAN (bridge), sim | The clamp's mV/A output read as AC volts (`MEAS:VOLT:AC? AUTO,DEF,(@{chan})` on the DAQ, `MEAS:VOLT:AC?` on a DMM), times **A per V** (100 for 10 mV/A). A power meter that reads amps: its own query, A per V = 1. Clamp the live conductor only: round the whole cord, live and neutral cancel. |
| Voltage detection | an AC-present module on a relay-board GPIO input (live/dead), a mains-rated meter on the LAN (V rms, below **dead below** is off), sim | Checks every switch, and the bench after every run (see Safety). |

Settings live in `Station.ac` (a new top-level key, so older saved benches pick up its defaults). Bring-up adds **With AC off: dead, and the clamp near zero** (never switches AC on), and the Setup check flags a clamp on a probe's DAQ channel or detection on the lid's GPIO.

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
| `src/kits.ts` | The three hardware kits, `applyKit`, `relayClashes`. |
| `src/bringup.ts` | The bring-up checks, `runCheck` (always leaves the bench safe), the report. |
| `src/BringUpPage.tsx` | The Bring-up page. |
| `src/connect.ts` | The connection wizard's logic: choices per instrument, what to tell the person, read-only test commands, judging replies, diagnosing errors, sharing equipment between projects, matching serial ports by USB id. |
| `src/ConnectWizard.tsx` | The wizard screen. |
| `src/workflow.ts` | The setup checklist: each page's state, the next step, serial devices not connected. |
| `src/tips.ts` | The hover explanations and page descriptions. |
| `src/projects.ts` | Projects and builds: stages, `formatBuild`/`parseBuild`/`compareBuild`/`nextBuilds`, `checkProject`, `buildsOf`, which project a run belongs to, localStorage helpers. |
| `src/ProjectPage.tsx` | The Project page: this project, builds tested, all projects, new project. |
| `src/operator.ts` | Operator mode logic, all pure: the label mask, the scan → lid → run → result state machine (`nextOp`), plain-words failure text (`explain`), retest count, PIN hash, sequence version. |
| `src/OperatorScreen.tsx` | The operator screen, the PIN dialog and the setup panel. |
| `src/history.ts` | IndexedDB storage; `yieldOf`, `perDay`, `pareto`, `spreadOf` (Cpk), `histogram`, the statistics CSV. |
| `src/HistoryPage.tsx` | The History page and its charts. |
| `src/equipment.ts` | The buying list. |
| `scripts/bridge.mjs` | The LAN bridge. |
| `scripts/make-sample.ts` | Regenerates `public/samples/elkpi-fixture.json` with Fixture Lab's own code. |

`npm run check:station -w apps/test-station` runs 156 checks. On the simulated bench: rail voltages from net names, a good board passes, each fault fails at the right step, Abort stops, and the supply is always switched off. On the interface board: guessed roles, J1–J3 pins, the open VCC, the single-ground warning, the netlist, and the errors for an unwired supply channel and a doubled meter channel, plus the divider for 12VA. The KiCad netlist is parsed back: balanced, version E, a footprint per pad and connector with unique ids, the same nets and GND nodes as the board, escaping, and the same output twice. It hasn't been opened in KiCad itself yet. Calibration: 1- and 2-point maths, refusing points too close together or a dead channel, divider gain, the expected-ratio warning, the five dividers on the ADC and their warnings clearing, and an uncalibrated channel that fails until a 1-point calibration makes it pass, with the raw reading in the result. Kits and bring-up: each kit's settings, relay clashes, every check passing on a good sim bench, the loopback finding a 7 % gain error, No skipping hands-on checks, and the sim's jumper and lid reset afterwards. History: first-pass and final yield with retests and an aborted run, empty days filled in, the Pareto, parsing older runs' values, mean, σ and Cpk against hand-worked numbers, histogram bins, and runs storing numbers with limits. Operator mode: the label mask, refusing blank, spaced and wrong labels, the lid flow (one run as the lid shuts, no restart with the lid left shut after a run, scan after the lid shut, a wrong label never arming, cancel disarming, scan-to-start without the lid), plain-words text for low, high and silent-firmware failures, station errors blamed on the station, retest counts, the PIN rules and hash, and the sequence version ignoring step ids but changing with a limit. Projects: the stage order, printing and parsing builds, sorting PB1 < PB2 < PB10 < FOT < EB < EB2 < PP < MB < MP, the next-build suggestions, names required and unique, PB needing a number, builds and versions seen in a project's runs, and older runs belonging to the project named after their board. Setup checklist: the page order, the simulated bench counting as ready, a missing board version blocking Run, missing serial devices named and cleared once connected, partly simulated benches and failed bring-up checks warning, and a sequence that can't fail warning without blocking. Connection wizard: every choice round-trips, RS-232 offered only where the supply has it, presets setting ports and commands while keeping typed addresses, the Numato renumbering probes, the guides asking for the right fields, the tests being read-only, judging passes, wrong families, silence, garbled text and bad numbers, diagnosing each bridge and socket error, the simulator passing the supply test, sharing equipment while keeping wiring, matching ports by USB id (and refusing to guess between identical adapters), and a failed test making Bench warn. AC mains: a mains sequence passing on the simulator with voltage and current read back, switching read back live and dead, a welded contactor stopping the run and being recorded and logged after it, the lid keeping mains off, a missing clamp or detector reported as a station error, 120 V against 230 V limits explained as too low, the real bench running with the mains side simulated, the wizard's verdicts and guide, clashes with probe channels and the lid input, the bring-up zero check passing and failing on a stuck contactor, and the settings shared with every project. Checked by hand against the real bridge and a pretend SCPI supply on 127.0.0.1: pass, bridge down, and a refused port.

## Not tested on hardware yet

Everything above has run against the simulator, and the bridge against a fake SCPI instrument. No real power supply, DAQ, Numato module or UART adapter has been connected yet. Check each instrument's commands on the bench first, with nothing on the fixture.
