# Circuit Lab

Run `npm run dev -w apps/circuit-lab` at the repo root. Select a starting example or Blank sheet. Click or drag parts onto the grid and connect dots by dragging or clicking pairs. Reuse a dot to make a branch. Crossings are unconnected. Click a wire to cut it. Select a part to change its value, press R to rotate, or Delete to remove. The browser remembers the current circuit. The Power Supplies links get separate saved workspaces.

## Experiments

- Full-wave power supply — hold B, then raise C1 from 220 to 1,000 µF. With the default load the peak-to-peak output drops from about 4.4 V to 1.25 V.
- TRIAC dimmer — compare lamp power at 30°, 90° and 150°. At 90° the resistive load receives about half its full power. The gate defaults to a phase controller synchronized to the first AC source. Wire G to use an external gate signal relative to MT1.
- Buck converter — plot the inductor current and vary PWM duty. Press Startup to see the initially uncharged filter.
- The other starters illustrate half-wave rectification, RC attenuation and an LED with a series resistor.

## Solver and limits

The TypeScript solver merges wired terminals into nodes. The first source's second terminal is the reference. Reading a part is differential, positive from terminal 1 to 2 (left to right before rotation). The bridge shows its DC output voltage and delivered current. For the other devices, positive current enters terminal 1. A negative average power means net delivery.

Each step solves a conductance matrix with Norton source equivalents, backward Euler capacitors and inductors, and up to 18 piecewise-linear switching iterations. A small shunt to the reference regularizes floating nets. Each cycle has 360 to 1,600 steps. The time base follows the first AC source, then the first PWM or pulse source, or 50 Hz. Normal display skips four cycles, or 20 for PWM. Slowly settling circuits may still show a transient. Startup skips none.

This teaching model supports the palette components only. It does not import SPICE netlists. Sources have 0.05 Ω internal resistance. Diodes have the selected threshold and 0.1 Ω on resistance. The lamp is resistive. Switches and the latching TRIAC have 0.02 Ω on resistance. External gate firing uses an absolute 0.9 V threshold with no gate current. No breakdown, thermal effects, magnetic saturation, real holding current, isolation or component ratings are modeled. Use the plots for qualitative learning only.

Run `npm test -w apps/circuit-lab` with Node 24 for numerical checks.
