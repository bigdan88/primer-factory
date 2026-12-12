# Test Station: run a board test from the browser

`apps/test-station` is step 2 after [Fixture Lab](fixture-lab.md). It loads the `fixture.json` Fixture Lab exports, builds a first test sequence from it, and runs that sequence on real instruments or a simulated bench. Run it with `npm run dev -w apps/test-station` (port 5182). Live: https://test-station-seven.vercel.app (the simulated bench works there as is; real instruments need Chrome or Edge on the station PC).

## Pages

| Page | What it's for |
|---|---|
| **Run** | Scan or type a serial number and press Enter: the sequence runs, each step shows its reading, limits and result, the console shows every command sent (→) and reply (←), and a big banner says PASS or FAIL with the first failure. **Abort** stops at once. On the simulated bench, pick a fault (1V8 low, a short on the supply, silent firmware) to show a failing board. |
| **Sequence** | Edit the steps: lid closed, power supply, supply current, wait, measure a probe, relay, AC mains, UART send/expect, operator check. Reorder, delete, add. Stop at the first failure, or run everything. Export/import as JSON. Saved per board in the browser. |
| **Bench** | Pick how each instrument is reached, connect serial devices, set SCPI commands, wire each probe to a meter input, see the station diagram and the buying list. |

The side panel shows the fixture, each instrument's state (green connected, amber simulated, red not connected) and this session's runs with first-pass yield. **export CSV** writes one row per step per run.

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
| `src/equipment.ts` | The buying list. |
| `scripts/bridge.mjs` | The LAN bridge. |
| `scripts/make-sample.ts` | Regenerates `public/samples/elkpi-fixture.json` with Fixture Lab's own code. |

`npm run check:station -w apps/test-station` runs 11 checks on the simulated bench: rail voltages from net names, a good board passes, each fault fails at the right step, Abort stops, and the supply is always switched off.

## Not tested on hardware yet

Everything above has run against the simulator, and the bridge against a fake SCPI instrument. No real power supply, DAQ, Numato module or UART adapter has been connected yet. Check each instrument's commands on the bench first, with nothing on the fixture.
