import { DEMOS } from "../src/demos";
export const groups = [
  {
    title: "Circuit design",
    ids: ["circuit-lab", "pcb-design-lab", "emi-emc-lab", "learn-power-supplies", "power-electronics-lab"],
  },
  { title: "Machines & energy", ids: ["dishwasher-lab", "motor-lab", "battery-lab"] },
  { title: "Inspection & test", ids: ["board-lab", "device-lab", "fixture-lab", "test-station"] },
  { title: "Code & control", ids: ["learn-arduino", "learn-git"] },
];
export const demo = (slug: string) => DEMOS.find((d) => d.slug === slug)!;
type Guide = [experiment: string, steps: string[], why: string, check: string, related: string[]];
export const guides: Record<string, Guide> = {
  "circuit-lab": [
    "Measure the ripple after a rectifier",
    [
      "Open Full-wave power supply. Locate the rectifier output, C1 and the load. The capacitor and load share a pair of nets.",
      "Place a voltage probe across the load. Use the same reference for the second channel at the transformer or source output.",
      "Double C1 and compare the output valleys. Try a current probe on the capacitor to see when it recharges.",
    ],
    "C1 supplies current between peaks. For nearly constant load current, the drop is roughly current × time between peaks ÷ capacitance. Larger capacitance can sharpen the charging pulses.",
    "A flat zero trace can mean both probe ends are on one net. Check the highlighted pins and the reference. Save a project before changing examples.",
    ["pcb-design-lab", "learn-power-supplies", "sdk"],
  ],
  "pcb-design-lab": [
    "Shrink a switching loop",
    [
      "Start with a converter layout or use Design PCB in Circuit Lab. Check the package and physical pin assignments before placing parts.",
      "Identify the input capacitor and switching path. Move the capacitor so its supply and return pads sit close to the switching pair.",
      "Route the short connections first. Inspect the return on the other layers, run the layout checks and inspect the 3D assembly.",
    ],
    "The path out and the path back enclose an area. Moving a capacitor can shorten one while lengthening the other. Compare the complete loop.",
    "Airwires represent outstanding connections. Check layer changes, clearance and footprint orientation before exporting to Altium or KiCad.",
    ["circuit-lab", "emi-emc-lab", "board-lab"],
  ],
  "emi-emc-lab": [
    "Separate two sources of cable noise",
    [
      "Start the conducted emissions example and hold the baseline spectrum. Record the two tallest peaks.",
      "Enable differential filtering. Compare the low-frequency peak with the one around 18.4 MHz.",
      "Add the common-mode choke and compare again. Use the near-field scan to look for the physical source.",
    ],
    "Differential current travels out on one conductor and back on the other. Common-mode current travels in the same direction on both. The two paths respond to different filters.",
    "Keep receiver settings constant. The limit and spectra are teaching estimates. A passing trace here cannot establish compliance.",
    ["pcb-design-lab", "learn-power-supplies"],
  ],
  "learn-power-supplies": [
    "Follow one cycle from AC to DC",
    [
      "Step through the inlet and fuse to Rectify. Locate the scope points and count the output peaks for one full input cycle.",
      "Advance to Smooth and replay the addition of C1. Compare the capacitor voltage with the short charging pulses.",
      "Continue to Snubber, π filter and Common-mode choke. Locate each addition on the board and compare its before and after traces.",
    ],
    "The reservoir carries the load through the valleys. The snubber damps a local switching transient. The π filter reduces ripple between stages. The choke opposes current shared by both conductors.",
    "Read the node label before comparing traces. Changing stage can also change the quantity, time base or voltage scale.",
    ["circuit-lab", "power-electronics-lab", "emi-emc-lab"],
  ],
  "power-electronics-lab": [
    "Find the edge of continuous conduction",
    [
      "Choose a buck converter. Set a target below the input voltage and find a suitable duty cycle.",
      "Step through the on and off intervals. Follow the path through the inductor and watch the current slope change sign.",
      "Reduce the load current while holding duty fixed. Find the first setting with a flat interval at zero current.",
    ],
    "In discontinuous conduction the inductor has given up its stored energy before the next cycle. The output becomes more sensitive to load.",
    "A taller ripple can come from a smaller inductance or a longer switching period. Change one control at a time.",
    ["learn-power-supplies", "battery-lab", "circuit-lab"],
  ],
  "dishwasher-lab": [
    "Diagnose a fill timeout",
    [
      "Play a normal cycle. Pause at the fill stage and identify the inlet valve, flow signal and controller command.",
      "Restart with the inlet fault. Compare commanded valve state with measured flow and water level.",
      "Advance through the timeout. Clear the fault and replay the same interval to confirm the wash stage starts.",
    ],
    "A controller command describes what should happen. The flow and level signals show what actually happened. If feedback never arrives, the sequence stops before heating.",
    "Compare the same cycle time in both runs. Use the exploded view to follow the water path and the board view to follow the signal.",
    ["motor-lab", "device-lab", "test-station"],
  ],
  "motor-lab": [
    "Identify four and five stepper leads",
    [
      "Choose a stepper and inspect the four-wire version with the virtual meter. Find two separate pairs that show finite resistance.",
      "Switch to five leads. Find the common lead by comparing its resistance to the other four. Look for four similar, smaller readings.",
      "Step through the drive sequence and follow the rotor. Compare the pulse count for a quarter turn with a hybrid stepper.",
    ],
    "The four-wire example has two independent windings. In the five-wire model the winding taps share a common point. The same pulse count can produce a different angle on another motor.",
    "Resistance alone cannot establish the complete phase order. Use the animation to verify the direction and check whether half stepping is active.",
    ["learn-arduino", "dishwasher-lab", "battery-lab"],
  ],
  "battery-lab": [
    "Find the group that stops discharge",
    [
      "Start a pack with identical series groups and record the baseline discharge time.",
      "Lower the initial charge of group two. Run again with the same load and note which group reaches the cutoff first.",
      "Rebalance the starting charge, then reduce that group’s health. Compare the remaining charge in the other groups.",
    ],
    "Series groups carry the same current. A weak group can reach cutoff while its neighbors still have energy. Equalizing the starting charge cannot replace lost capacity.",
    "Keep series count and load fixed when comparing health. Export the curves to CSV to inspect the instant of cutoff.",
    ["power-electronics-lab", "motor-lab"],
  ],
  "board-lab": [
    "Trace a signal across four layers",
    [
      "Open the sample board and schematic together. Search for the MIDI receive signal and select a matching endpoint.",
      "Follow the highlight through the schematic and across the board. Explode the layers and locate each via.",
      "Compare the endpoints, route length and via count with the converter clock. Export the signal list to CSV.",
    ],
    "The schematic explains which pins share a net. The layout reveals the route and layer changes between those pins.",
    "If a signal disappears, check the visible layers and the active schematic sheet. A net may continue on a different page.",
    ["pcb-design-lab", "fixture-lab", "device-lab"],
  ],
  "fixture-lab": [
    "Turn a test point into a drill location",
    [
      "Load the example and select a test point. Note its reference, board face and coordinates.",
      "Follow its probe through the 3D stack and find the matching opening on the guide plate.",
      "Inspect the closest pair of probes. Check spacing and tooling clearances before exporting a probe map and DXF.",
    ],
    "The physical probe barrel and guide need clearance around the contact. A tiny accessible copper pad can still be too close to a neighboring probe.",
    "Verify the board origin, units and mirrored face against the plate drawing. Confirm the map with known locations before fabrication.",
    ["board-lab", "test-station"],
  ],
  "test-station": [
    "Catch a low supply rail",
    [
      "Use Sample run with the simulated reference board. Record the voltage at TP6 and its pass band.",
      "Choose the low 1.8 V rail condition and run the same sequence. Locate the first failing step.",
      "Compare TP6 with the 1.71 V minimum and inspect the skipped tests. Restore the reference board and rerun.",
    ],
    "The sequence checks prerequisites first. A failed rail invalidates later firmware tests, so skipped checks give no evidence about firmware quality.",
    "Check the simulated board condition and selected sequence before comparing reports. This exercise needs no physical instruments.",
    ["fixture-lab", "board-lab"],
  ],
  "device-lab": [
    "Inspect a hidden board in a STEP assembly",
    [
      "Load the example assembly and orbit to see the seam between enclosure halves.",
      "Advance the teardown and watch the labels follow the parts. Pause with the board exposed.",
      "Isolate the board and use a section cut to inspect a connector opening. Restore the assembly and compare the fit.",
    ],
    "Exploding the assembly exposes the order of parts. A section through the assembled geometry shows how the features line up at their original positions.",
    "Return the explode control to zero before interpreting distances between parts. Check that the correct pieces are visible.",
    ["board-lab", "dishwasher-lab"],
  ],
  "learn-arduino": [
    "Measure an LED fade one pulse at a time",
    [
      "Start with Blink. Follow the output pin through the resistor and LED to the return.",
      "Move to PWM fade. Pause the trace around a quarter duty cycle and measure the high interval.",
      "Repeat at three-quarter duty. Compare the pulse periods and the LED brightness.",
    ],
    "The digital pin changes how long it stays high each cycle. The LED receives a different average current even when the pulse amplitude stays the same.",
    "Check the selected pin against the sketch. If the output changes but the LED stays dark, trace its orientation and the return connection.",
    ["circuit-lab", "motor-lab", "learn-git"],
  ],
  "learn-git": [
    "Predict a merge before you run it",
    [
      "Create a commit and a branch in the sandbox. Add a commit to the new branch.",
      "Move back to main and merge. Watch the branch pointer move along the existing history.",
      "Repeat with a new commit on each branch before merging. Count the parent links on the result.",
    ],
    "A fast-forward moves the branch pointer to an existing descendant. When both branches have advanced, a merge commit can record their two histories.",
    "If the graph is unchanged, inspect the staging area and current branch. An edit only enters history when committed.",
    ["learn-arduino", "circuit-lab"],
  ],
};
