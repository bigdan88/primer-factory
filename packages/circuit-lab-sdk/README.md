# Circuit Lab SDK 1.0

Use the same component catalog, project reader and transient solver as Circuit Lab 2.0 in a browser or Node. The SDK prepares an editable lab project from a named net list or reviewed image observations. It has no network client, model credentials or hosted dependency.

**Building a Simulate button?** Give your coding agent [INTEGRATE.md](INTEGRATE.md). Try the [synthetic playground](https://primer-hub-wine.vercel.app/wiki/index.html#playground) or [download the starter kit](https://primer-hub-wine.vercel.app/wiki/circuit-lab-kit-1.0.0.zip).

## Run in 60 seconds

From the repo root with Node 24 and `npm ci` completed, run these commands.

```sh
npm run build -w packages/circuit-lab-sdk
node packages/circuit-lab-sdk/examples/verify.mjs
npm test -w packages/circuit-lab-sdk
```

For another project, install the kit's local tarball with `npm install ./primer-circuit-lab-sdk-1.0.0.tgz`. Or run `npm pack -w packages/circuit-lab-sdk` after building. The ESM bundle includes the simulator and validator. Import `dist/index.js` directly from a static server for plain HTML. No registry publication is needed. A full gallery build produces the [kit layout](INTEGRATE.md#1-get-a-matching-pair).

```js
import { prepare, simulate } from "@primer/circuit-lab-sdk"

const result = prepare({
  version: 1, title: "Equal divider", reference: "GND",
  parts: [
    {ref:"R1", kind:"r", value:10, unit:"kohm", pins:{"1":"VIN","2":"OUT"}},
    {ref:"R2", kind:"r", value:10, unit:"kohm", pins:{"1":"OUT","2":"GND"}}
  ],
  fixtures: [{ref:"VS", kind:"dc", value:5, unit:"V", pins:{"1":"VIN","2":"GND"}}],
  probes: {A:"VIN", B:"OUT"}
})
if (result.status !== "ready") throw Error(JSON.stringify(result.issues))
const run = simulate(result)
if (run.status === "ok") console.log(run.B.mean, run.B.unit) // approximately 2.5 V
```

## Public API

| Function | Result |
| --- | --- |
| `fromObservations(source, observations, setup)` | Joins three schema-validated objects. Same result as `prepare`. See [example source](examples/source.json), [observations](examples/observations.json), [setup](examples/setup.json) and [resulting circuit](examples/circuit.json). |
| `prepare(circuit)` | Validates and lays out a v1 circuit. Creates real wires and checks resulting net membership. Returns a discriminated union. |
| `listComponents()` | Fresh array of supported device kinds, pins, unit strings, native ranges, frequency flags and catalog profiles. [Generated JSON](data/components.json). |
| `simulate(ready, {cycles = 3, startup = false} = {})` | Synchronous transient run with 1–10 whole cycles. `ok` includes A and B traces, `dt`, `startTime` in seconds and `warnings`. `failed` includes issues. |
| `launch(ready, labUrl = "/circuit-lab/index.html")` | Browser-only same-origin handoff. Returns `{status:"opened"}` or `{status:"blocked", message}`. Call directly from a user gesture. |
| `version` | Package version string. The normalized input uses numeric `version:1`. The lab file inside `projectJSON` has its own version 2. |

`prepare` and `fromObservations` take **parsed JSON objects**. Supply only declared fields. A `ready` result contains `circuit`, `fixtureRefs`, `warnings` and the complete `projectJSON` string. Pass the result unchanged to `launch` or `simulate`. To change values, build a new input and prepare it again. Do not hand-edit generated wires or construct a fake ready object.

Other statuses contain `issues[]` with a machine code, field or reference path, message and sometimes a normalized evidence point. Never launch without `ready`. Validation can stop at the first structural fault. Re-run after each correction.

| Status | Typical codes | Action |
| --- | --- | --- |
| `invalid` | schema, parameter, duplicate_ref, duplicate_pin, unit, pin, frequency, probe | Fix the adapter, fields, units or ranges. |
| `needs_review` | stale, crop_boundary, missing_pin, uncertain_pin, model_required, value_mismatch, label_collision, floating, dangling, shorted_source, source_required | Ask for evidence, model approval or operating conditions. |
| `unsupported` | component, model | Offer supported choices only after review or leave the snippet unsimulated. |

## Mapping rules

- Use the package declarations in `dist/types.d.ts` and draft 2020-12 schemas for [circuit](data/circuit.schema.json), [source](data/source.schema.json), [observations](data/observations.schema.json) and [setup](data/setup.schema.json). Schemas describe shape. `prepare` also enforces device and connectivity rules.
- The total is 1–48 parts including fixtures, at most 512 generated wires. References are unique ignoring case, begin with an ASCII letter, and use at most 32 letters, digits, underscores or hyphens. Net names are case-sensitive and at most 64 characters. Give distinct electrical domains different names. Labels become connections only through the reviewed pin assignments.
- Map **logical** terminals in `pins` by name. Sources and passives use `"1"` and `"2"`. Voltage is positive at 1 relative to 2. Positive current source direction is 1 to 2. Diodes use A and K. BJTs use C, E, B. FETs use D, S, G. Amplifiers use OUT, V-, IN+, IN-, V+. The full-wave bridge uses AC1, AC2, +, -. TRIAC uses MT2, MT1, G. See `listComponents()` for exact keys.
- Missing pins block preparation. Explicit `null` is allowed only for unused connector pins and a TRIAC gate using the internal firing angle. Connector pins are `Pin 1` through `Pin N`. Set value 0, unit `none` and include `connector`, for example `{"type":"header","pitch":2.54,"rows":1,"columns":4}`. Pitch is in mm. Headers and sockets support 1 or 2 rows, box headers require 2 rows. These families take 2–20 columns with 2 or 2.54 mm pitch. Wire headers use one row at 2, 2.5 or 3.96 mm. Screw terminals use one row at 3.5, 3.81, 5 or 5.08 mm. Both single-row families take 2–12 columns. A connector alone provides no source or conducting branch.
- Supply one explicit reference, at least one independent source and two probes. Each used net must have at least two pins and be structurally reachable from the reference through components. This check does not guarantee a DC return or convergence. If an output has no termination, agree on its load before adding one. Fixtures become real simulated components.
- Use string `"OUT"` for net voltage relative to the reference, `{"plus":"OUT","minus":"SENSE"}` for differential voltage, or `{"ref":"R1","pin":"1"}` for current entering a logical pin. Trace units are V or A. Samples include both endpoints. Time at index i is `startTime + i * dt`. Each channel also reports min, max, mean and rms.
- Values are finite numbers with explicit, case-sensitive units. `ohm`, `kohm`, `Mohm`, `mohm` differ. The solver uses Ω, µF, mH and mA internally for r, c, l and current. Common conversions include nF, pF, uF, H, uH, A and mV. AC uses `Vrms`. Provide `hz` only for ac, pulse and pwm. Pulse starts low with a 50% duty cycle. PWM denotes a switch with a duty setting in %. The first AC source, else the first PWM/pulse source, else 50 Hz sets the cycle duration. The default skips four cycles of warm-up, or twenty with PWM. Use startup for initial conditions.
- The catalog describes the **primary parameter** of each model. For example NPN value is beta, MOSFET value is threshold voltage, and LED value is a forward drop. The source adapter must resolve ambiguous BOM values before calling the SDK. With a part number, supply either an approved exact profile ID matching the kind and primary value, or explicit `model:"generic"` with user-visible warnings. Never choose the first profile automatically. Equivalents and mirrors are labeled. Profile values are teaching approximations.
- The SDK does not OCR images, infer missing rails, order parts, run manufacturer SPICE macros or certify designs. The adapter for observations assumes one-to-one pin mappings. Multi-unit devices, hidden supply pins, tied package pins and unsupported ICs need explicit review or a separate validated model. Use a worker for expensive simulations and enforce payload and runtime budgets in your host.

## Maintenance

`src/schema.ts` generates the four committed schemas. `src/registry.ts` reads Circuit Lab's own catalog. Rebuild after changing either and review the generated JSON diff. Keep the SDK and viewer at one revision. After `npm run offline`, run `node apps/primer-hub/tests/sdk.browser.mjs` with Playwright and Chrome installed to exercise the wiki, packaged kit, private launch and offline fallback.
