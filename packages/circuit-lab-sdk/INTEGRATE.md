# Add Simulate beside a schematic snippet

**Instructions for a coding agent working in the consuming application.** Implement this in the existing snippet viewer. Keep its stack, authentication, extraction workflow and data boundaries. The integration has three inputs, one local library and one static web app. There is no hosted simulation API, API key or PDF upload endpoint.

**Expected result.** On a complete snippet the user clicks **Simulate** once. A new tab opens Circuit Lab with an editable schematic, labeled nets, the approved test sources and load, and two live measurements. On a partial snippet the user sees the specific unresolved connections on the drawing. They can correct them and retry. Never substitute a similar example to get a trace.

## 1. Get a matching pair

- [Download the 1.0.0 starter kit](https://primer-hub-wine.vercel.app/wiki/circuit-lab-kit-1.0.0.zip). It includes a runnable HTML example, the npm tarball, SDK source contracts and the matching built lab. Download only code from the public site. Keep real data inside the approved work environment.
- Alternatively, clone [primer-factory](https://github.com/bigdan88/primer-factory), record the Git revision and use Node 24 from its root. Run `npm ci`, `npm test -w packages/circuit-lab-sdk` and `npm run build -w apps/primer-hub`. Extract `apps/primer-hub/dist/wiki/circuit-lab-kit-1.0.0.zip`. The SDK guide lives at `packages/circuit-lab-sdk/INTEGRATE.md` in the repo and `sdk/INTEGRATE.md` in the kit. All relative links below work from either location.
- In the extracted folder, run `node sdk/examples/verify.mjs`. Expect `PASS 1.501 V` and a question about C8. Serve the extracted directory with your static server on localhost, for example `python -m http.server 8080 --bind 127.0.0.1`. Open [the example](http://127.0.0.1:8080/) and try both checkbox states. The demo uses synthetic, hand-labeled observations. It makes no model requests.
- Copy the **entire** `circuit-lab/` directory to a static path on the same private origin as the work app. Keep its relative asset paths. Serve the actual HTML, JS and fonts at that path ahead of any SPA catch-all. Check `/circuit-lab/index.html` loads the lab directly behind normal work authentication. If mounted elsewhere, pass the correct URL to `launch`. The lab's gallery link points to the parent `index.html`.
- Put `primer-circuit-lab-sdk-1.0.0.tgz` in the consuming repo’s `vendor/` folder and run `npm install ./vendor/primer-circuit-lab-sdk-1.0.0.tgz` there. Commit the dependency and lockfile per your own policy. There is no public npm registration to resolve. For plain HTML use the included `sdk/dist/index.js` as a local ES module.
- Start with [button.mjs](examples/button.mjs) and the [sample page](examples/index.html). The example page is served at the root of the kit. Replace the module import in button.mjs with `import {fromObservations, launch} from "@primer/circuit-lab-sdk"` if using the tarball.

## 2. Map one row before building UI

Inspect an existing snippet detail response and the component that renders a row. Use the existing server-side permission checks. The work app owns extraction, edits, model approvals and fixture selection. Return a plain object `{source, observations, setup}` to the row. These are three **separate documents**.

| Argument | Owner and example | Rules |
| --- | --- | --- |
| `source` | Your database. [Example](examples/source.json) · [schema](data/source.schema.json) | Include the nested `source` metadata and `parts` array. Preserve snippet ID, revision, reference designators, numeric values, case-sensitive units and part numbers. Normalize text like 100 nF into 100 and nF. Reject unknown or conflicting values. `image` is optional metadata. The SDK never reads that location. |
| `observations` | Approved private extraction service. [Example](examples/observations.json) · [schema](data/observations.schema.json) | Use the same revision. Give the service the schematic crop, known parts and [vision instructions](examples/Vision-instructions.md). Request only the JSON object. Validate it server-side. Each physical pin gets one local net ID or a documented unresolved state. |
| `setup` | Reviewed application configuration. [Example](examples/setup.json) · [schema](data/setup.schema.json) | Bind the approval to the same snippetId and revision. Map physical pin strings to logical terminal names for each exact symbol and package. Set the model, reference, test sources, terminations and two probes. Use the [component registry](data/components.json) and [unit rules](README.md). |

A table of parts and values alone cannot establish which pins share copper. If a trusted net list already exists, skip vision and call `prepare(circuit)` with the [normalized example](examples/circuit.json) and [schema](data/circuit.schema.json). Use that path for source components requiring extra settings such as frequency. Do not expose simulator file internals to the model.

### Extraction and review contract

1. Reuse an approved model service within your organization. If none exists, implement the typed adapter boundary and a review interface for manual pin assignments. Keep the synthetic input behind a demo or test flag. Report the unconfigured service clearly.
2. Cache extraction by authorized tenant, snippet, revision, crop bounds and extractor version. Invalidate the prepared result on image, parts, connections, pin map, model, test setup or SDK version changes. Ignore late async responses for a previously selected row. Retain original evidence and record user corrections separately.
3. Preserve the exact physical pin map. For example a verified package might map physical pins `{"1":"E","2":"B","3":"C"}` to an NPN. Verify that mapping per part. Never infer pin order from a package silhouette. Only assign a supported profile when its kind, part number and primary value match. Require approval to use `"generic"` and show the warning. A family name on a source row is descriptive. The application must validate the approved kind against that source and package.
4. Confirm the reference and off-crop operating conditions. Never assume an unlabeled rail is 3.3 V, a cropped pin is grounded, or the example's 10 kΩ load belongs to a work design. The test bench and any inferred ports must be reviewable. Do not join separate nets just because the text looks similar. Reject conflicting same-scope labels until reviewed.
5. Call `fromObservations` on the reviewed result. Check `status`, even if the model returned no questions. Display every issue with its path and message as plain text. For a returned `at` location, place a marker at `left + x × renderedImageWidth` and `top + y × renderedImageHeight` relative to the crop. Account for zoom, pan, CSS letterboxing and the PDF transform. Use [the masked example](examples/needs-review.json) as a test. Let the reviewer expand the crop or record a corrected connection, then revalidate the full object.

## 3. Wire the click

Prepare once after extraction and whenever the inputs change. Keep the actual tab launch synchronous in the user's click. If extraction is expensive, prepare on row expansion or let the first action be **Prepare simulation**. An awaited network request in the click can lose the browser gesture.

```ts
import { fromObservations, launch, simulate } from "@primer/circuit-lab-sdk"

// For each fresh row or revision, after your private adapter has returned JSON.
const result = fromObservations(source, observations, setup)
if (result.status !== "ready") {
  showReview(result.status, result.issues)
} else {
  showAssumptions(result.circuit.fixtures ?? [], result.warnings)
  offerProjectDownload(result.projectJSON)
  setSimulateHandler(() => {
    const opened = launch(result, "/circuit-lab/index.html")
    if (opened.status === "blocked") showLaunchError(opened.message)
  })
  // Optional preview inside a worker. Circuit Lab also runs its own simulation.
  const preview = simulate(result, { cycles: 3 })
  if (preview.status === "ok") showPreview(preview.B, preview.dt, preview.warnings)
  else showReview(preview.status, preview.issues)
}
```

The `show…`, `offer…` and `set…` functions are your app's UI hooks. [button.mjs](examples/button.mjs) is the runnable DOM implementation without the optional preview. Tear down handlers and object URLs when the row changes. Put **Simulate** next to the crop. Provide keyboard access, loading, retry and a distinct review state. With popup blocking or disabled storage, let users save `projectJSON` as `snippet.circuit.json` and open it via **Projects** in the private lab.

### Deployment and data boundaries

- Use HTTPS or localhost. Both apps must share scheme, hostname and port. Do not iframe the public gallery or send designs through a cross-origin link. Use a trusted, fixed launch path. A successful launch means the browser accepted navigation. Test the hosted path separately.
- The tab reads and removes a one-use project from its own session storage. Only a random nonce goes in the URL. Unconsumed entries are rejected after 60 seconds. Reloading a consumed URL requires reopening from the snippet. Use Projects to keep edits. Ordinary lab autosave stays separate. Explicit project exports, shared links and creating a linked PCB can persist design data. Apply your app's data policy to these features, storage and browser extensions.
- Keep originals, engineering metadata, credentials and corrections out of public URLs, third-party logging and this repository. Serve reviewed static artifacts internally. The SDK performs no network calls. Keep the original BOM and model approvals in your app. The editable file contains simulator settings and the test fixtures. Exclude fixtures from any production BOM or PCB workflow.
- Use the teaching solver for exploration. Its simplified device models and structural validation do not verify a drawing, exact silicon behavior or suitability for production. Surface solver warnings and any approximations. Compare critical results with an independently verified reference.

## 4. Acceptance checks before handing back the change

- [ ] With the shipped complete sample, the button opens a tab titled Circuit Lab with the **PWM input filter** selection. R17 is 1 kΩ, C8 is 0.1 µF, VTEST is a 3.3 V pulse at 1 kHz, RLOAD is 10 kΩ. A is PWM_IN, B is FILTER_OUT, both relative to GND. A three-cycle preview has 1,081 samples and mean B within 0.005 V of 1.50 V.
- [ ] With the masked sample, show **Which net is connected to C8 pin 2 beyond the bottom of this crop?** beside the evidence. No tab opens. Correcting the missing connection re-enables the button.
- [ ] Exercise stale revision, duplicate pin, bad unit, unknown model, shorted source, missing reference, missing source and popup blocking. A previously valid result must never launch for another row.
- [ ] Verify two simultaneous launches, ordinary lab autosave preservation, the expired-link screen and project-file recovery. Inspect requests for unexpected destinations and check that no circuit data appears in the launch URL.
- [ ] Run the consuming app's type checks, tests and real browser flow. Return the changed files, exact hosting path, extraction and approval assumptions, tests run and any unsupported component cases. Flag missing real inputs explicitly.
