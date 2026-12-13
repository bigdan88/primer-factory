# Test station shopping list

What to buy for a Test Station that many projects share: the station once, a starting stock of fixture parts, then one bed-of-nails fixture per board design. Prices as of 12 December 2026. The working copy people edit and comment on is the Claude Doc "Test station shopping list"; keep this file in step when the list changes.

## Summary

The station is bought once and shared by every project; each new board design adds only its own fixture. Setting up costs about **$1,900–3,200 (USB kit)**, **$2,300–3,450 (Bench kit)** or **$7,400–9,400 (Lab kit)**, including a starting stock of probes and fixture parts. After that, each project's fixture takes about $70–150 of parts plus $3–7 per test point, mostly drawn from that stock.

| Bought once | USB kit | Bench kit | Lab kit |
| --- | --- | --- | --- |
| Station computer (Raspberry Pi 5 setup) | $300–450 | $320–470 | $320–470 |
| Instruments | $600–800 | $990–1,015 | $6,100–7,000 |
| Station-side wiring | $60–90 | $60–90 | $60–90 |
| Starting stock for fixtures | $650–1,300 | $650–1,300 | $650–1,300 |
| Storage | $190–350 | $190–350 | $190–350 |
| Tools | $120–200 | $120–200 | $120–200 |
| **Total, without mains** | **about $1,900–3,200** | **about $2,300–3,450** | **about $7,400–9,400** |

| Each new project | Cost |
| --- | --- |
| Fixed fixture parts: plates, posts, clamps, lid switch, interface board, storage box | $70–150 |
| Per test point: one probe and one receptacle | $3–7 |
| Example: Elk Pi, 10 test points | $100–220 |

Mains-powered boards add $500–1,350 of safety and measurement hardware, once. Prices are US dollars before tax and shipping. Instrument and probe prices come from distributor listings (linked in each section); other items are estimates marked "est.". Raspberry Pi prices rose sharply in 2026 with memory shortages.

## Built for many projects

The instruments, computer and station-side cables stay put; a fixture is a self-contained unit that plugs in. Every fixture carries its own plates, clamps, lid switch and a small interface board wired to its probes, and ends in the same five connectors the station's Wiring page lays out. Changing projects means unplugging one fixture, plugging in the next, and picking its project in the app.

- **Size the meter for your biggest board, not the first one.** Count the test points you will measure on the largest board you expect. The app drives one relay module, so the Bench kit's 16 relays are shared between the meter mux and any switching steps: comfortable up to about 10 measured probes. The Lab kit's DAQ970A takes 20 probes per DAQM901A card and up to three cards (60 probes).
- **Pick that kit now.** Moving from the Bench kit to the Lab kit later replaces both instruments; adding DAQM901A cards later does not.
- **Standardise on one probe family** (for example 100 mil, with one or two tip styles), so every fixture uses the same receptacle, drill size and insertion tool, and spares are interchangeable.
- **Keep a stock** of probes, receptacles, acrylic and hardware, bought by the hundred or the full sheet, and restock from the fixtures you build. Per-unit prices drop sharply at those quantities.
- **Name everything the way the app does**: project, build and board version, so fixtures, files and run history line up.

**Which kit:** for many projects, the Lab kit if any board has more than about 10 measured test points; otherwise the Bench kit, which is accurate enough for ±1 % limits. The USB kit suits a cheap or portable second station for rough checks.

## Station computer

A Raspberry Pi 5 runs the whole station: Chromium on Raspberry Pi OS opens the Test Station page and talks to the USB instruments with Web Serial, and the LAN bridge (`npm run bridge`) runs on the Pi's Node.js. Use a desktop or laptop instead only if your IT rules require it.

| Item | Qty | Why | Price |
| --- | --- | --- | --- |
| Raspberry Pi 5, 8 GB ([listing](https://www.canakit.com/raspberry-pi-5-8gb.html?cid=USD)) | 1 | Runs the browser, the bridge and the run history. 4 GB is enough if 8 GB is scarce. | $95–200 |
| Official 27 W USB-C power supply | 1 | The Pi 5 needs it to power several USB devices | $12 est. |
| Active Cooler | 1 | Keeps the Pi from slowing down in an enclosed station | $5 est. |
| Case with room for the cooler (or a DIN-rail mount) | 1 | Protection; DIN mount if the station has a rail | $10–20 est. |
| NVMe SSD base + 128–256 GB SSD, or a 64 GB A2 microSD | 1 | The run history lives in the browser on this disk: an SSD survives years of writes | $15–60 est. |
| Raspberry Pi Touch Display 2 (7 in), or any HDMI monitor | 1 | The operator screen | $60 est. |
| Powered USB 3 hub, 7-port | 1 | The relay board, UART cable, RS-232 adapter, ADC module and scanner need more ports than the Pi's four | $30 est. |
| 5-port gigabit Ethernet switch | 1 | Bench and Lab kits: the Pi and both LAN instruments | $20 est. |
| USB barcode scanner, keyboard mode | 1 | Scans serial numbers; the operator screen starts the run | $30–60 est. |
| Small keyboard and mouse | 1 | Engineer setup; the operator screen needs only the scanner | $25 est. |

## Instruments

Buy one kit. Every model below has a preset in the app; the Bring-up page checks each one on arrival.

### USB kit: everything on USB, no bridge

| Item | Qty | Notes | Price |
| --- | --- | --- | --- |
| [Rigol DP832](https://www.testequity.com/brand/RIGOL/category/All/31578-1-DP832) triple-output supply | 1 | Driven over its RS-232 port | $449 |
| USB to RS-232 adapter (FTDI chip) + DB9 cable | 1 | Check the DP832 manual for a straight or crossover cable | $20 est. |
| Numato USB GPIO module with analog inputs ([32-ch](https://numato.com/product/32-channel-usb-gpio-module-with-analog-inputs), [64-ch](https://www.digikey.co.uk/en/products/detail/numato-lab/GP640001/17282497)) | 1 | Needs one 10-bit ADC input per measured probe. Numato lists up to 7 analog inputs on the 32-channel board, fewer than the Elk Pi's 9: confirm the count on the datasheet, or pick the 64-channel board | $60–110 (32-ch), about £179 ex VAT (64-ch, UK) |
| Numato 8-channel USB relay module with GPIO inputs | 1 | Relays plus the lid switch on GPIO 0 | $50–80 est. |
| [FTDI TTL-232R-3V3](https://www.digikey.com/en/products/detail/TTL-232R-3V3/768-1015-ND/1836393) cable | 1 | The board's UART, 3.3 V logic | about $24 |

### Bench kit

| Item | Qty | Notes | Price |
| --- | --- | --- | --- |
| [Rigol DP832](https://www.testequity.com/brand/RIGOL/category/All/31578-1-DP832) triple-output supply | 1 | On the LAN, through the bridge | $449 |
| [Siglent SDM3045X](https://www.transcat.com/siglent-sdm3045x-sdm3045x-302451) 4½-digit bench DMM | 1 | On the LAN; the LAN port is standard on the X model | $399 |
| [Numato 16-channel USB relay module](https://numato.com/product/16-channel-usb-relay-module) (RL160001) | 1 | Relays 0–8 switch each probe to the DMM, the rest are free, lid switch on a GPIO | $101–126 |
| 12 V DC adapter, 2 A | 1 | The RL160001 has 12 V relay coils | $15 est. |
| [FTDI TTL-232R-3V3](https://www.digikey.com/en/products/detail/TTL-232R-3V3/768-1015-ND/1836393) cable | 1 | The board's UART, 3.3 V logic | about $24 |
| Cat6 patch cables | 3 | Pi, supply and DMM to the switch | $10 est. |

### Lab kit: most accurate

| Item | Qty | Notes | Price |
| --- | --- | --- | --- |
| [Keysight E36313A](https://www.keysight.com/us/en/product/E36313A/160w-triple-output-power-supply-6v-10a-2x-25v-2a.html) triple-output supply | 1 | On the LAN, through the bridge | $2,340–3,030 |
| [Keysight DAQ970A](https://www.keysight.com/us/en/product/DAQ970A/data-acquisition-system.html) data acquisition mainframe | 1 | Three card slots | $2,994 list |
| [Keysight DAQM901A](https://uk.farnell.com/keysight-technologies/daqm901a/armature-multiplexer-20-ch-daq/dp/2912862) 20-channel multiplexer | 1 | One isolated H/L pair per probe; add cards past 20 probes | about $720–860 |
| Numato 8-channel USB relay module with GPIO inputs | 1 | Relays plus the lid switch on GPIO 0 | $50–80 est. |
| [FTDI TTL-232R-3V3](https://www.digikey.com/en/products/detail/TTL-232R-3V3/768-1015-ND/1836393) cable | 1 | The board's UART, 3.3 V logic | about $24 |
| Cat6 patch cables | 3 | Pi and both instruments to the switch | $10 est. |

Lead times vary: one distributor showed 64 days for the SDM3045X and 45 days for the E36313A. If your lab already owns a supply or DMM from these families, start there.

## Starting stock for fixtures

Buy these once, in bulk, and build every project's fixture from them. Quantities cover roughly the first five fixtures of about 15 test points each; restock as drawers empty.

| Item | Qty | Spec to match | Price |
| --- | --- | --- | --- |
| 100 mil spring probes in your main tip style, e.g. Smiths SH-100 ([listing](https://www.alliedelec.com/interconnect-devices-inc-sh-100-h-6-7-g-w-ceramic-ball/71005197/)) or QA Technology 100-25 series ([listing](https://www.testequity.com/brand/QA-Technology/category/All/100-SDN250S-100-SDN250S)) | 100 | Spear or cone for through-hole test points and vias, crown for pads with solder. Spring force and travel from the datasheet. A second tip style can come later | $210–430 |
| Receptacles from the same probe family, e.g. [Smiths R-100](https://nz.mouser.com/c/connectors/contact-probes) | 100 | Press-fit in a 1.73–1.78 mm hole (#50 drill), Fixture Lab's 100 mil preset. Wire-wrap tail | $60–270 |
| Cast acrylic sheet, 6 mm, about 600 × 900 mm | 2 | Probe plates and lids. Cast, not extruded: it drills without cracking | $80–140 est. |
| Cast acrylic sheet, 3 mm, about 600 × 900 mm | 1 | Nests | $25–40 est. |
| Precision dowel pins, stainless: an assortment plus packs of 2.5 and 3 mm | 1 set | Tooling pins through the boards' mounting holes | $30 est. |
| M3 nylon standoffs, 12 mm, and M3 screws | 50 each | Push fingers (6 mm diameter, 3.2 mm lid hole). Nylon, so a finger can't short anything | $15 est. |
| M4 standoffs (assorted lengths), screws and nuts | 1 assortment + 100 | Corner posts, lid stops and legs (4.3 mm holes), lengths from Fixture Lab's Build panel | $30 est. |
| Vertical toggle clamps | 5 pairs | Two per fixture hold the lid on its stops so every probe compresses | $75–125 est. |
| Safety-rated lid switches, normally open | 5 | One per fixture | $50–100 est. |
| Perfboard, 2.54 mm, about 100 × 160 mm | 10 | Each fixture's interface board | $25 est. |
| 2 × 10 IDC box headers, 6-way and 2-way 5.08 mm terminal blocks, 1 × 6 and 2-pin headers | 10 sets | The interface board's J1–J5 | $40 est. |
| Kynar wire-wrap wire, 30 AWG | 2 spools | Receptacle tails to the interface board | $20 est. |
| 0.1 % metal-film resistor kit | 1 | USB kit only: dividers for rails over 3.3 V | $20 est. |

Check the probe's free height above the plate and its travel against Fixture Lab's settings (8 mm free, 2.5 mm compression by default) before the first cut. To try probes before committing to a family, a mixed probe-and-receptacle kit ([VXB, 100 pieces](https://vxb.com/products/pro-grade-test-probe-pogo-pin-receptacle-kit-for-p), about $50) is a cheap way to test fit and travel. Marketplace "P100" packs vary in size between sellers: measure before drilling.

## Each new project's fixture

Everything here comes from the starting stock except the storage box. One fixture per board design: Fixture Lab exports its plates, probe map and `fixture.json`, and its **Build** panel gives the exact dowel and standoff lengths.

| Part | Qty per fixture | From stock | Cost |
| --- | --- | --- | --- |
| Probes and receptacles | One each per test point, plus 2–3 spare probes | Yes | $3–7 per test point |
| Probe plate and lid (6 mm), nest (3 mm) | 3 plates, board size + 15 mm a side | Yes | $15–30 |
| Dowels, push fingers, corner posts, legs | 2 + 3–6 + 4 + 4 | Yes | $10–15 |
| Toggle clamps | 2 | Yes | $15–25 |
| Lid switch | 1 | Yes | $10–20 |
| Interface board with J1–J5, wired per the Wiring page | 1 | Yes | $10–15 |
| Clear latching storage box | 1 | No | $10–20 |
| **Total** | | | **$70–150 + $3–7 per test point** |

## Station-side wiring

Built once: a harness from the instruments that ends in the mating half of the five connectors every fixture carries, so a fixture swap is five plugs.

| Item | Qty | For | Price |
| --- | --- | --- | --- |
| 20-way ribbon cable, 2 m, + IDC sockets | 1 + 4 | J1 Measure: meter, ADC module or mux relays to the fixture. For the Lab kit, the DAQM901A end is loose wires in its screw terminals | $10 est. |
| 18 AWG red/black twisted wire + 4 mm banana plugs | 3 m + 6 | J2 Power: each supply output, + twisted with its − | $15 est. |
| 6-way 5.08 mm pluggable terminal block plugs | 3 | J2's mating half (spares for fixtures in storage) | $10 est. |
| 2-way 5.08 mm plugs and 2-pin housings | 6 each | J4 relay outputs and J5 lid switch | $10 est. |
| 24 AWG stranded hook-up wire, 6 colours | 1 set | Relay and lid-switch leads | $15 est. |
| Bootlace ferrules + crimper kit | 1 | Clean wire ends in every terminal block | $20 est. |

The FTDI cable from the instrument kit plugs straight into each fixture's J3.

## Safety and AC mains

Skip this section if your boards run only from the bench supply. For boards that take mains, the hardware must make it impossible for mains to be on with the lid open, whatever the software does; the app checks the lid too, but never on its own. Have the mains wiring designed and checked by someone qualified under your site's electrical safety rules.

| Item | Qty | Why | Price |
| --- | --- | --- | --- |
| Isolation transformer, sized for the board's input power | 1 | Takes the board off earth so a probe touch can't return through it | $150–450 est. |
| Mains-rated contactor with a 12 V coil | 1 | Switched by a relay channel, so the relay board never carries mains | $30–60 est. |
| RCD / GFCI and a fuse holder with fuses | 1 each | Trips on a leak to earth; limits a short | $40–80 est. |
| Emergency stop button, latching, in the contactor coil circuit | 1 | Cuts mains at once, whatever the software does | $20–40 est. |
| Safety lid switch in series with the contactor coil (a second one, separate from the GPIO switch) | 1 | Mains drops the moment the lid opens | $20–40 est. |
| Isolated USB-UART adapter | 1 | Replaces the FTDI cable when the board's logic is mains-referenced | $30–60 est. |
| Grounded metal or polycarbonate enclosure for the mains parts, with DIN rail | 1 | Keeps live parts out of reach | $60–150 est. |
| Warning labels and a station light | 1 set | Shows when mains is live | $20 est. |
| AC current clamp with a voltage output (mV per A, BNC), with a low range for a few amps | 1 | Measures what the board draws from mains; read on a spare DAQ channel or a DMM. Clamp the live conductor only | $100–400 est. |
| AC-present input module (optoisolated, rated for your mains voltage), on a relay-board GPIO input | 1 | Tells the station mains really came on and really went off, so a welded contactor is caught before the lid opens | $20–60 est. |

A programmable AC source (Chroma 61500 or ITECH IT7300 series) replaces the transformer and contactor when you need set voltage, frequency or input-power readings; budget several thousand dollars. An AC power meter with LAN can stand in for both the clamp and the detection module, giving V rms and A rms in one box. A mains-rated LAN DMM (CAT II 300 V or better, fused leads) across live and neutral also works as detection, with the voltage as well.

## Storage

Storage is set up once and grows a box at a time as projects arrive. Store each fixture assembled, with the lid on, so the probe tips are covered and nothing bends them. Label everything with the project, build and board version the station uses (for example "Elk Pi · PB2 · rev A"), so the right fixture comes off the shelf for the run.

| Item | Qty | Holds | Price |
| --- | --- | --- | --- |
| Wire shelving unit, 4–5 shelves, about 90 × 45 cm | 1 (add one per ~20 fixtures) | Fixture boxes standing on edge like books, labels facing out; one shelf for the starting stock | $60–100 est. |
| Clear latching storage boxes, sized to the plates | 1 per fixture (counted in each project's cost) | An assembled fixture with its dowels, a printout of its probe map and its board version | $10–20 each est. |
| Vertical file sorter or magazine rack | 1 | Uncut acrylic sheet offcuts and old-revision plates, upright with their film on; acrylic left leaning at an angle warps | $15 est. |
| Hinged compartment boxes with adjustable dividers | 3–6 | Probes and receptacles in their tubes, one compartment per part number and tip style; new and used kept apart | $8–15 each est. |
| Small-parts drawer cabinet, 40–60 drawers | 1 | Dowels by diameter, standoffs by length, M3/M4 screws, connectors, clamps, lid switches, resistors | $30–60 est. |
| ESD-safe bins or trays, red and green | 2 | Boards waiting, failed and passed, beside the station | $20 est. |
| Static-shielding bags | 1 pack | Boards that leave the station | $10 est. |
| Label maker + tape | 1 | Boxes, drawers, plates and cables | $30–50 est. |

When a board revision retires, keep its fixture until the last boards of that version are out of the field; a fixture costs little to store and a lot to rebuild.

Keep the instruments' manuals, the probe and receptacle datasheets and each fixture's Fixture Lab files (DXF, probe map, `fixture.json`) in a shared folder named the same way as the labels.

## Tools and consumables

Most labs already have a soldering station, so it isn't listed. Cutting the plates needs a laser cutter or CNC router; if you have neither, send the DXF or SVG files to an online laser-cutting service.

| Item | Qty | For | Price |
| --- | --- | --- | --- |
| #50 carbide drill bits (1.78 mm) | 5 | Receptacle holes. Drill a test hole in scrap and check the press fit first | $15 est. |
| Drill bits for the dowels and screws (2–6 mm, 3.2 mm, 4.3 mm) | 1 set | Tooling, finger and corner holes, if the cutter doesn't drill them | $15 est. |
| Receptacle insertion tool for your probe family | 1 | Pressing receptacles in straight and to the right depth | $15–40 est. |
| Probe extraction tool | 1 | Swapping a worn probe without pulling its receptacle | $10–30 est. |
| Wire-wrap tool for 30 AWG | 1 | Receptacle tails | $15–30 est. |
| Digital calipers, 150 mm | 1 | Checking hole sizes, probe heights and standoff lengths | $25 est. |
| IDC crimp tool (or a bench vise) | 1 | Ribbon cable sockets | $15–30 est. |
| Isopropyl alcohol and lint-free swabs | 1 | Cleaning probe tips; flux on tips causes false failures | $10 est. |
| Spare probes, 10–20 % of the installed count | ongoing | Replacing worn or flux-fouled tips | as for the probes above |

## Before you order

- [ ] List the boards you expect to test in the next year or two, and count the measured test points on the largest: that picks the kit.
- [ ] Check whether your lab already owns any of that kit's instruments.
- [ ] Choose one probe family and one or two tip styles; order the probes, receptacles and insertion tool together, and confirm free height and travel against Fixture Lab's settings.
- [ ] Build the first fixture from the starting stock before ordering more probes, to confirm the drill size and press fit.
- [ ] USB kit: confirm the ADC module has an analog input for every measured probe on your largest board.
- [ ] Boards that take mains: have the safety section reviewed before buying it.
- [ ] Re-check Raspberry Pi and instrument prices and lead times on the day you order.

## Sources

Prices are from distributor and maker listings found on 12 December 2026; "est." marks typical street prices, not quotes.

- Raspberry Pi 5 8 GB: [CanaKit](https://www.canakit.com/raspberry-pi-5-8gb.html?cid=USD), [TechRadar on the 2026 price rises](https://www.techradar.com/pro/as-memory-costs-spark-raspberry-pi-price-hikes-avoid-this-usd200-standalone-board-trap-canakits-usd260-8gb-bundle-is-the-smarter-buy)
- Rigol DP832: [TestEquity](https://www.testequity.com/brand/RIGOL/category/All/31578-1-DP832)
- Siglent SDM3045X: [Transcat](https://www.transcat.com/siglent-sdm3045x-sdm3045x-302451)
- Numato 16-channel relay module: [Numato](https://numato.com/product/16-channel-usb-relay-module), [DigiKey](https://www.digikey.com.au/en/products/detail/numato-lab/RL160001/17282498)
- Numato GPIO modules with analog inputs: [Numato 32-channel](https://numato.com/product/32-channel-usb-gpio-module-with-analog-inputs), [DigiKey 64-channel](https://www.digikey.co.uk/en/products/detail/numato-lab/GP640001/17282497)
- FTDI TTL-232R-3V3: [DigiKey](https://www.digikey.com/en/products/detail/TTL-232R-3V3/768-1015-ND/1836393)
- Keysight E36313A: [Keysight](https://www.keysight.com/us/en/product/E36313A/160w-triple-output-power-supply-6v-10a-2x-25v-2a.html), [Transcat](https://www.transcat.com/keysight-e36313a-dc-power-supply-triple-output-160w-usb-lan)
- Keysight DAQ970A and DAQM901A: [Keysight](https://www.keysight.com/us/en/product/DAQ970A/data-acquisition-system.html), [Farnell](https://uk.farnell.com/keysight-technologies/daqm901a/armature-multiplexer-20-ch-daq/dp/2912862)
- Spring probes and receptacles: [Allied (Smiths SH-100)](https://www.alliedelec.com/interconnect-devices-inc-sh-100-h-6-7-g-w-ceramic-ball/71005197/), [TestEquity (QA Technology)](https://www.testequity.com/brand/QA-Technology/category/All/100-SDN250S-100-SDN250S), [Mouser contact probes](https://nz.mouser.com/c/connectors/contact-probes), [VXB probe kit](https://vxb.com/products/pro-grade-test-probe-pogo-pin-receptacle-kit-for-p)
