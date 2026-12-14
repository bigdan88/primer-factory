# Circuit Lab 2.0

Run `npm run dev -w apps/circuit-lab` at the repo root. Select a starting example or Blank sheet. Click or drag parts onto the grid and connect dots by dragging or clicking pairs. Reuse a dot to make a branch. Crossings are unconnected. Click a wire to cut it. Select a part to change its value, press R to rotate, or Delete to remove. The browser remembers the current circuit. The Power Supplies links get separate saved workspaces.

## Find and compare parts

Choose **Parts** and type a name or filter by family. Click a device or drag it onto the sheet. Use **Swap type** to keep all the wires and change to another diode, BJT, FET or amplifier in the same family. The replacement starts at its default value. **Reverse polarity** exchanges a diode’s terminals while keeping the wire endpoints on the grid. **Rotate** turns a part with its connections attached.

- **Rectifiers** offers a two-part half-wave circuit (one silicon diode and a resistive load) and a four-terminal full-wave bridge rectifier. **Explore** has both with the same 12 V RMS input and 100 Ω load. Compare the number of output pulses per AC period, then try the full-wave supply with a reservoir capacitor. The [center-tapped full-wave](https://www.allaboutcircuits.com/textbook/semiconductors/chpt-3/rectifier-circuits/) example uses two opposite AC sources to represent the two halves of a secondary winding, each at 12 V RMS relative to the center tap. [Follow the two conducting paths](https://www.allaboutcircuits.com/textbook/experiments/chpt-5/full-wave-bridge-rectifier/).
- **Op-amps & ICs** includes a voltage-feedback amplifier and a push-pull comparator. Connect both rails. Start with the non-inverting circuit and change R1. Its ideal gain is 1 + R1 / R2, limited here by the supply and finite open-loop gain. [Analog Devices shows the feedback equations](https://www.analog.com/media/en/selection-guides/Equation_Pullout.pdf#page=1).
- **Bipolar transistors** includes NPN, PNP and both Darlington polarities. A piecewise-linear junction drives a gain stage limited by an effective 2 Ω saturation resistance. Vary the base resistor and probe B and C. [Toshiba explains the change in current gain at saturation](https://toshiba.semicon-storage.com/ap-en/semiconductor/knowledge/faq/mosfet_common/are-transistors-driven-by-current-or-voltage.html).
- **Field-effect transistors** includes N and P enhancement MOSFETs, depletion MOSFETs and JFETs. The model has a square-law channel, a MOS body diode or a JFET gate junction. Compare the response to zero gate-source voltage. [JFET gate bias controls depletion](https://www.allaboutcircuits.com/textbook/semiconductors/chpt-2/junction-field-effect-transistors/).
- **Diodes** includes silicon rectifier, signal, Schottky, Zener, TVS, LED and photodiode models. The photodiode control adjusts photocurrent. Zener breakdown acts in reverse, and the TVS limits both polarities. [Special-purpose diode overview](https://www.allaboutcircuits.com/textbook/semiconductors/chpt-3/special-purpose-diodes/).

## A short experiment

1. Choose **Full-wave power supply** and watch channel B across R1. In **Faults**, open C1. The dashed trace keeps the healthy circuit visible. The load now loses voltage between rectified peaks.
2. Clear the fault, then open **Monte Carlo**. Choose **Ripple p-p**, change C1 tolerance to 20% and run 100 builds. Adjust the pass limits or inspect the highest-ripple build. Applying it changes component values on the schematic. Undo restores the originals.
3. In **Thermal**, select R1 and vary the ambient temperature and cooling. Follow **Show board temperatures** to see that result on the assembly. Choose a pin to highlight its net.
4. Try **Import SPICE** with the included RC low-pass. In **Bode plot**, the half-power point is near 1.59 kHz. Change R1 to 2 kΩ and run the sweep again. The cutoff moves to about 796 Hz.

## Projects and netlists

**Projects** saves named copies in this browser and reads and writes versioned `.circuit.json` files. The project contains the schematic, probes, individual component tolerances, package settings and active faults. Analysis results and run controls are temporary. Use CSV for numerical results. Sharing encodes the project in the link fragment. Anyone with the link can read it. Shared links leave the normal autosaved workspace untouched. For offline use or long links, send the project file instead.

**Import SPICE** takes pasted text or a local netlist. Use node 0 for the reference. Begin a title with `*` or `.title` to disambiguate it from a part. Preview shows model substitutions and skipped directives before replacing the sheet. Imported node names are attached to a pin on each net.

```spice
* RC low-pass
Vin in 0 AC 1
R1 in out 1k
C1 out 0 100n
.ac dec 50 10 1Meg
.end
```

The reader implements a subset of [ngspice netlist syntax](https://ngspice.sourceforge.io/docs/ngspice-manual.pdf#page=93). R, L and C values are in ohms, henries and farads. M is milli and Meg is mega. It accepts DC current sources and DC, AC, SIN and seven-argument PULSE voltage sources. SIN delay and damping must be zero. AC magnitude is represented on the time scope by a 1 kHz sine with the specified peak. The [SPICE terminal order](https://ngspice.sourceforge.io/docs/ngspice-manual.pdf#page=673) is C/B/E for Q, D/G/S for J and D/G/S/bulk for M. Tie bulk to source. Use NPN, PNP, NJF, PJF, NMOS or PMOS directly or declare a matching model. Only BF for BJTs, VTO for FETs and BV for Zener diodes are read from model cards. Other parameters are ignored with a warning. Diode names default to silicon, with explicit SCHOTTKY and LED aliases. Op-amp subcircuits require manual placement. Literal `.param` assignments and `{name}` references are supported. Linear sweep requests are resampled logarithmically. The reader does not execute scripts, load includes or expand subcircuits. It rejects unsupported devices and identifies the offending line.

## Analyses

- **Bode plot** solves the complex linear circuit at 2 to 1,200 logarithmically spaced frequencies. Choose the voltage source and two output pins. Gain uses the actual input terminal voltage and phase unwraps across the sweep. Other sources have zero AC drive. On a switching circuit the bias slider freezes the conducting states at one time sample. This cannot predict frequency conversion or closed-loop switching dynamics.
- **Monte Carlo** runs 2 to 2,000 trials in a local worker. Uniform draws span the tolerance interval. Normal draws use a standard deviation of one third of that interval’s half-width and reject samples beyond three standard deviations. Each part varies independently, subject to its model limits. The seed reproduces the draws. Failed runs are counted separately. Yield is the share of valid results between inclusive limits. Correlations measure linear association with the selected output.
- **Thermal** uses average loss over the current scope window. With ambient temperature A, loss P, thermal resistance θ and heat capacity C, each package follows T(t) = A + Pθ(1 − exp(−t/(θC))). The defaults are illustrative. L and C loss resistance is applied only when estimating heat. The model omits coupling and electrical feedback.
- **Faults** makes an open 1 GΩ or a short 1 mΩ. A full-wave bridge rectifier short connects its DC output pins. Source faults remove the internal drive. Restore individual devices or clear all faults. Faults persist when changing views.
- **3D PCB** generates generic through-hole packages and routes both layers from terminal connectivity. Click a part, orbit, inspect copper, download a parts list or show heating. Red dashed paths identify unrouted connections. A flat routing view is available without WebGL 2. This is a conceptual board without manufacturing checks or real footprint assignments.

## Continue with layout

In the bundled gallery, select **3D PCB** and then **Open in PCB Design Lab**. The [layout editor](../pcb-design-lab/README.md) opens the schematic with unrouted footprints. Move components, route traces and add vias there. For separate installations, download a Circuit Lab project and open it in PCB Design Lab using **Files**.

## Working on a large sheet

Drag empty grid space to pan. Scroll or pinch to zoom around the pointer from 10% to 400%. The percentage resets the scale to 100%. Fit or double-click the grid to frame all the parts. The expand icon hides the scope while you work. Parts and saved blocks can be placed on either side of the original sheet in both axes. The simulator supports 48 parts per design.

## Export to Altium

Select **Export to Altium** to download the entire circuit as a binary `.SchDoc`. Open it directly in Altium Designer. The sheet includes generic components with editable designators, values, electrical pins, wires and junctions. It also includes frequency as a parameter for AC, pulse and PWM parts. If the router cannot draw a clear connection, matching net labels join the wire stubs. Separate any coincident pins on different nets before exporting.

Pin 1 corresponds to terminal .0, pin 2 to .1 and so on. Full-wave bridge rectifiers use AC1, AC2, + and −. TRIACs use MT2, MT1 and G. BJTs use C, E, B. FETs use D, S, G. Op-amps and comparators use OUT, V−, IN+, IN−, V+. Replace teaching models such as the clocked switch with appropriate circuitry, verify pin mappings, and assign real parts and footprints before PCB layout. Scope channels, probes, waveforms and simulator models stay in Circuit Lab.

The writer uses the [binary schematic record format](https://dev-docs.kicad.org/en/import-formats/altium/index.html) and aligns wires with [Altium electrical pin ends](https://www.altium.com/documentation/altium-designer/components-libraries/creating-schematic-symbol). Tests read the result with Board Lab and independently reconstruct connectivity from the file.

## Experiments

- Full-wave power supply — hold B, then raise C1 from 220 to 1,000 µF. With the default load the peak-to-peak output drops from about 4.4 V to 1.25 V.
- TRIAC dimmer — compare lamp power at 30°, 90° and 150°. At 90° the resistive load receives about half its full power. The gate defaults to a phase controller synchronized to the first AC source. Wire G to use an external gate signal relative to MT1.
- Buck converter — plot the inductor current and vary PWM duty. Press Startup to see the initially uncharged filter.
- The other starters illustrate half-wave rectification, RC attenuation and an LED with a series resistor.

## Solver and limits

The TypeScript solver merges wired terminals into nodes. The reference is the imported node 0, otherwise the return of the first voltage source or the second terminal of the first part. Reading a part is differential, positive from terminal 1 to 2 (left to right before rotation). The full-wave bridge rectifier shows its DC output voltage and delivered current. For the other devices, positive current enters terminal 1. A negative average power means net delivery.

Each step solves a conductance matrix with Norton source equivalents, backward Euler capacitors and inductors, and up to 18 piecewise-linear switching iterations. A small shunt to the reference regularizes floating nets. Each cycle has 360 to 1,600 steps. The time base follows the first AC source, then the first PWM or pulse source, or 50 Hz. Normal display skips four cycles, or 20 for PWM. Slowly settling circuits may still show a transient. Startup skips none.

The solver uses the palette models for imported and hand-wired circuits. Voltage sources have 0.05 Ω internal resistance. The silicon rectifier and Schottky use a fixed drop with 0.1 Ω series resistance. Amplifiers have a 2 Ω output resistance, ideal inputs, instantaneous gain and rail clipping. The Bode plot linearizes at the selected sample. The lamp is resistive. Switches and the latching TRIAC have 0.02 Ω on resistance. External gate firing uses an absolute 0.9 V threshold with no gate current. The model omits device bandwidth, recovery time, thermal feedback, magnetic saturation, real holding current, isolation and component ratings. Only Zener and TVS devices model reverse breakdown. Use the plots for qualitative learning only.

Run `npm test -w apps/circuit-lab` with Node 24 for numerical checks.
