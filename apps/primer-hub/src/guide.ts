// Each line is a pause for the audience. The first line sets up the
// experiment. Subsequent lines follow one real interaction in the lab.
export const cues: Record<string, string[]> = {
  "circuit-lab": [
    "Follow the green output trace. It drops between charging pulses. What if we increase C1?",
    "The larger capacitor feeds the load for longer. Compare the higher valleys with the dashed trace.",
  ],
  "pcb-design-lab": [
    "The shaded area marks the switching loop. Watch what happens when C2 moves closer to the switch.",
    "The shorter path reduces the estimated loop area. The dashed outline shows the original placement.",
  ],
  "emi-emc-lab": [
    "The tallest peak crosses the orange target. First, try filtering the differential noise.",
    "The low-frequency peak falls. Noise shared by both wires still gets through at 18.4 MHz.",
    "A common-mode choke lowers the remaining peak. The modeled spectrum is now below the target.",
  ],
  "dishwasher-lab": [
    "The controller opens the inlet valve and expects the water level to rise.",
    "The valve has an ON command, but flow stays at zero. How long will the controller wait?",
    "After two minutes, the controller closes the valve and prevents the wash and heat stages.",
  ],
  "test-station": [
    "The simulated bench checks the supply current, voltage rails and firmware. Start with a reference board.",
    "All checks passed. Now send a second board through the same sequence with a low 1.8 V rail.",
    "TP6 falls below the 1.71 V minimum. The white marker shows the reference reading. Later tests are skipped.",
  ],
  "board-lab": [
    "One connection can span multiple components and layers. Trace a signal from the schematic to the board.",
    "The highlighted pads belong to the MIDI receive signal. Follow the same selection on both views.",
    "The converter clock takes a different path. Compare the copper length, via count and endpoints.",
  ],
  "device-lab": [
    "The enclosure hides the control board, display and fasteners. Separate the parts to see their order.",
    "The callouts follow the parts as they separate. Now inspect the main board on its own.",
    "With the case hidden, the board shape, openings and mounting features are easier to inspect.",
  ],
  "fixture-lab": [
    "Ten contacts on this PCB need ten matching positions on the fixture.",
    "The highlighted contact follows the probe stack. Where should the guide plate be drilled?",
    "The marked hole maps the same test point into fixture coordinates.",
    "Check the closest pair against the required spacing before exporting the probe map.",
  ],
  "learn-power-supplies": [
    "The rectifier makes both half cycles positive. Its output still falls toward zero twice per mains cycle.",
    "C1 charges near the peaks and supplies the load in between. Compare output voltage with charging current.",
  ],
  "power-electronics-lab": [
    "At the initial load, inductor current flows throughout the switching cycle.",
    "At light load, current reaches zero before the next pulse. Look for a flat segment on the lower trace.",
  ],
  "battery-lab": [
    "The starting pack has four series groups. What happens when one has less usable charge?",
    "Group two empties first and stops the discharge. The other groups still have energy left.",
    "Balancing changes the starting charge. The weaker group still limits the usable capacity.",
  ],
  "motor-lab": [
    "Watch the operating point on the torque–speed curve as the mechanical load increases.",
    "The shaft stops producing mechanical power. Winding current can still flow at zero speed.",
  ],
  "learn-git": [
    "The feature is ready to merge. What happens if both branches have moved?",
    "The new commit keeps both lines of history as parents.",
    "When main has no separate work, Git can move the branch pointer forward without a merge commit.",
  ],
  "learn-arduino": [
    "The output pin switches between two voltages. How does the LED appear to fade?",
    "Each pulse stays high for a different fraction of its period. Freeze the output to measure it.",
    "At one-quarter duty, the pin is high for about a quarter of each period.",
    "At three-quarter duty, the high interval is three times as long. The pulse frequency stays the same.",
  ],
};
