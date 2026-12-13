# EMI / EMC Lab

Find a noise source, follow the coupling path and test a change at the receiver. The first three views use one 12 V buck converter. Immunity switches to a separate logic input so the connector and protected pin can be compared.

## First experiment

1. Select **Quiet the input** and **Hold trace**. The largest signal in this example is the 400 kHz switching fundamental.
2. Enable **LC input filter**. The fundamental drops, but a group of harmonics near 18 MHz still exceeds the orange target. Select **Common** to follow the return through stray capacitance and the chassis.
3. Enable **Common-mode choke**. Compare the new peak with the held reading. Click a harmonic to pin the cursor, move with the arrow keys and press Escape to return to peak tracking.
4. Try **Follow the return** with more stray capacitance. Then test the loop and cable separately, find the magnetic hot spot, protect the input and repeat with a burst. The challenge selector also offers free experimentation. Progress is stored locally when browser storage is available.

**CSV** exports every sample even when the analyzer shows a peak envelope. A changed clock produces new harmonics. Empty cells preserve the difference between a missing sample and a zero reading.

## Use a PCB layout

From a buck exercise in [PCB Design Lab](../pcb-design-lab/README.md), choose **Files → Test layout in EMI / EMC Lab** in the bundled gallery. Alternatively, save a layout and open its `.pcb.json` file with **PCB layout**. Both routes use the same PCB reader. Unsupported circuits are rejected. Incomplete routing and layout flags trigger a placement warning.

The lab uses the PCB lesson's V1, S1, D1, C2, L1 and C1 connections. The S1–D1–C2 pad polygon supplies an area and a probe location. The drawn tracks provide context only. Switching, load, filter and coupling parameters come from the lab. Hold a radiated trace and switch between **Wide loop**, **Tight loop** and your imported layout.

## What the model represents

The amplitudes, exercise targets and responses in [model.ts](src/model.ts) are illustrative. The model omits detector bandwidth, phase, component parasitics beyond the selected assumptions, calibrated antenna factors and full-wave fields. A completed challenge says nothing about regulatory compliance.

- **Conducted** spans 150 kHz to 30 MHz. The source uses pulse harmonics proportional to |sin(πnD)| / n and a first-order edge roll-off. The common-mode path adds capacitive coupling and a 19 MHz resonance. Differential and common amplitudes combine by root sum of squares. [TI’s common-mode application note](https://www.ti.com/lit/wp/slvafj9/slvafj9.pdf#page=4) explains the different return paths.
- **Radiated** spans 30 to 300 MHz. Loop amplitude scales with pad area. The cable resonance follows a quarter-wave approximation of 75 MHz divided by length in metres. The RC snubber lowers the assumed Q of a 58 MHz resonance. See [TI on loop placement](https://www.ti.com/lit/an/snva755/snva755.pdf#page=6) and [RC snubber design](https://www.ti.com/lit/an/slvaex2/slvaex2.pdf#page=8).
- **Near field** uses a distance-weighted map of relative pickup. The H probe emphasizes the hot loop and the E probe emphasizes S1. The map and hot-spot score use local coupling. The analyzer also includes the switching spectrum. See [Rohde & Schwarz on near-field debugging](https://cdn.rohde-schwarz.com/pws/campaigns/rsa/Rohde_Schwarz_Precompliance_EMI_Debug_AppNote_V1.pdf#page=12).
- **Immunity** applies a synthetic single pulse or a train of six longer pulses. The TVS clamp has residual overshoot that depends on placement. A first-order filter models pin response. The kV control scales the source and the traces show the coupled disturbance in volts. These are invented exercise waveforms. See [TI on ESD protection layout](https://www.ti.com/lit/an/slvaex9b/slvaex9b.pdf#page=3).

## Development

From the repository root, run `npm run dev -w apps/emi-emc-lab`. Run `npm test -w apps/emi-emc-lab` with a Node version supporting type stripping. Use `npm run build -w apps/primer-hub` to include cross-lab links.
