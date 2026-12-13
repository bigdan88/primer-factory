# Learnings log

Mistakes already made, and what fixed them. Add to this when something bites.

## Rendering and motion

| Symptom | Cause | Fix / rule |
|---|---|---|
| Git commit discs vanished mid-animation | The drop's bounce overshot *below* the slab. The parts interpenetrated, which made a depth-sort cycle, and the slab was drawn over the discs. | `dropHeight` now lands, then hops *up*, and never goes below rest. The sort's cycle fallback picks the node with the fewest dependencies. **Rule: nothing goes below the floor.** |
| Everything rebuilt on every lesson change | Prims were matched by order across lessons | Across epochs, match by exact geometry; inside a lesson, match by order; `key` overrides both. |
| Running simulation stuttered | Every tick started a new 520 ms tween | Burst rule: a change within 140 ms of the last one snaps. |
| Hot label looked washed out | A CSS fill transition fought the motion engine's fade | Don't put CSS transitions on SVG that the engine animates. |
| The grid didn't line up with the models | The grid was drawn in screen space | Draw the grid in world space at the floor z, so it rotates with the scene. |
| Moving "current" dots were invisible on bright traces | Glows use `mix-blend-mode: screen`, so amber on amber vanishes (and any glow fades on the light paper) | Draw dots near-white over coloured traces, and keep them on a dark surface such as the PCB. |

| Parts drew in the wrong order at 45° | Rotated plan AABBs grow and overlap at non-quarter angles | Sort with world AABBs plus `viewDir(k)` (`sortSolids(items, view)`). |
| An overlay hid part of the scene | The camera fitted the whole stage | Pass `reserve` to `IsoStage`; `place()` fits beside or below it. |
| The scene still sat under the scope at the default angle | `place()` required a clear region to keep 70% of the full zoom, so it always fell back | Threshold is 55%. Check the default view *and* the 45° view. |
| Only one part of a circuit animated at a time | Flow was one dot stream that hopped between paths | One `Branch` per path, all integrated from `t`; give each dot a per-branch, per-path `key`. |
| Current dots vanished on amber traces | `screen` blend on a bright colour | Near-white dots, no blend. |

| `CFB.find(cfb, "Board6/Data")` returned nothing | cfb's paths start at the root entry | Use a leading slash: `CFB.find(cfb, "/Board6/Data")`. |
| Altium pads parsed as zero records | `Pads6` has no outer record length: the type byte is followed directly by six length-prefixed subrecords | Read pads with their own loop (see `apps/board-lab/src/altium.ts`). |
| A section showed only the back of the cut | The kept half faced away from the default iso camera | Keep the half beyond the plane (normal +x), so the cut faces the camera. Back faces draw coral, so the cut looks filled. |

| A 30 MB STEP assembly took ~32 s to open | OpenCascade tessellates every face in the browser | Convert samples once with `apps/device-lab/scripts/step-to-mesh.mjs` (opens instantly); read user files in a Web Worker so the page stays live. |
| Exploding along the axis of widest spread picked x | Four corner screws spread far sideways | Count identical parts once at their mean centre; let the user override the axis. |
| Parts inside a case exploded through its floor | Parts were split above/below the case's centre | Parts contained in the biggest part leave through its open side (where the other parts sit), stacked so each clears the last. |
| The first camera fit was too tight | OrbitControls orients the camera on the next frame, so the fit used the old orientation | Call `camera.lookAt(target)` before measuring. |

| Starting an animation zoomed in instead of out | Turning the labels on refitted the camera to the current (assembled) pose and replaced the animation's goal | While a sequence runs, every refit frames its end state (`fit(false, 1)`). |
| Copper pours drew with no net, so power planes couldn't light up | A pour's pieces (`Regions6`, `ShapeBasedRegions6`) store net 0xFFFF and point at their polygon instead | Look the net up in `Polygons6` by the polygon index. |
| A tour stop lit up nothing | Most small parts in a PcbDoc have no 3D body, so there was nothing to make glow | Mark the stop's parts on the board surface too: coral pads plus an outline. |
| Tour stops on underside parts showed nothing | The camera looks at the top side | Go under the board when most of the stop's parts are on the bottom (`from: "below"` to force it). |
| The plane islands were invisible on the exploded stack | The other layers' dimmed copper and the slabs drew over them | For that stop, show only the layers in question (`layers: [...]`). |
| Most part tags on a net vanished | Pads of one net sit close together, so the tags collided and the losers were hidden | Lift a colliding tag on a longer leader until it finds space; hide it only after several tries. |
| Board layers and faded parts flickered, or hid each other | three.js sorts transparent objects by their centres; big flat sheets 0.1 mm apart sort unpredictably, and sheets that wrote depth hid the layers behind | Sheets don't write depth; set `renderOrder` each frame from the view side: far parts, then layers far to near, then near parts. |
| Seen from below, the layers vanished | Copper and top-mask sheets were `FrontSide` | All sheets `DoubleSide`. |
| See-through parts showed coral patches | The section-cap shader paints every back face, cut or not | Only under `#if NUM_CLIPPING_PLANES > 0`. |
| Exploded-view labels blinked and swapped sides during the take-apart | Each frame re-chose sides and order from the parts' current positions; in a straight stack most parts sit within a pixel of the middle, so camera damping flipped them | Lay labels out from the parts' end positions, keep each label's side between frames (deal near-middle ones alternately), and fade each in once its part is halfway out. |

## Shell and UI

| Symptom | Cause | Fix |
|---|---|---|
| A flyout scrolled the whole page | It sat in normal flow | `.flyout { position: fixed }` |
| The lesson strip scrolled the page on change | `scrollIntoView` scrolls every ancestor | Scroll the strip's own `scrollLeft` instead. |
| The side panel grew wider than the window | A widget SVG with `width: 100%` inside a `1fr` grid column has a large min-content width | Use `minmax(0, 1fr)` columns (now on `.side` and in `Scope`). |
| `e.target.closest is not a function` | A synthetic event on `window` has a non-Element target | Guard with `e.target instanceof Element`. |
| Code highlighting broke | A regex lookbehind in the highlighter | Avoid lookbehind; tokenise left to right. |
| The Board Lab mode buttons vanished | Side panels were flex items with `min-height: 0` and scrolling bodies; when a panel below grew, the View panel shrank and scrolled its own top out of sight | Panels in a scrolling column get `flex: none` and no inner scroll; the column scrolls as a whole. |
| Sheet symbols didn't link to their sheets | The top sheet names some sheets without the extension (`Codec`, not `Codec.SchDoc`) | Compare sheet names with `sheetKey()` (lower case, no folder, no `.SchDoc`). |
| A PcbDoc part's Comment (its value) isn't in `Components6` | Altium stores it as a text primitive in `Texts6`; `SOURCEDESCRIPTION` is the library description | Compare the description, and label it so. Read `Texts6` if values matter. |
| Match parts across revisions by `SOURCEUNIQUEID`, not the designator | Re-annotation renames parts, and multichannel copies share a designator | It's a path of ids (sheet symbol, then part), unique per copy and stable across revisions. |
| Test points "on the other side" were reported for every Elk Pi TP | TP parts are through-hole (layer 74, multi-layer), so the same pad is reachable from both sides | Count a pad as out of reach only if no probe on this side already lands on it. Through-hole TPs: probe the bottom on a tie. |
| Elk Pi has no testpoint flags | Many designs mark test points only by a `TP…` part | Detect both: the `Pads6` flag bytes after the layer (`0x80` top, `0x01` bottom) and the designator. |
| The hosted Test Station couldn't reach the bridge on localhost, though curl with its Origin worked | Chrome's Local Network Access: a public site needs the user's permission to reach localhost (the embedded browser pane reports it "denied") | Say so in the error and on the Bench page; the local dev server needs no permission. |
| A good board failed "Firmware boots" | The boot banner arrived while the rails were measured, and the UART step cleared the receive buffer before listening | A UART step that only listens keeps lines that already arrived; a step that sends clears first, so only the reply counts. |
| A schematic part matched one board part out of six | A multichannel sheet (used once per channel) repeats designators on the board: the Elk Pi has six R1s | Map a designator to *all* board parts and light every copy. |
| The board kept turning after jumping to Top view mid-drag | OrbitControls' damping keeps applying the glide left over from the drag (`_sphericalDelta`, `_panOffset`) after we set the camera | Zero those before any preset view (`BoardView.still()`). |

## Tooling

| Symptom | Cause | Fix |
|---|---|---|
| Console showed errors that no longer happen | Errors kept "from an earlier page load" (stale HMR mid-edit) | Reload and only trust errors without that suffix. |
| A deploy was blocked by Claude Code's permission check | Deploys publish publicly, so auto mode refuses them | The user runs `npm run deploy -- <slug>` themselves, or allows it in their permission settings. |
| Animations froze while testing | The hidden browser pane throttles rAF | Patch rAF with `setTimeout`; see [recipes/verifying.md](recipes/verifying.md). |
| Edits written by a Python script turned `\n` into real newlines inside TS strings | Escaping through two layers | Edit TS with a proper editor tool, not shell or Python string replacement. |
| Backticks in summaries or commit messages broke the shell | The shell interpreted them | Use a heredoc or a message file for commit messages. |
| Ended up in detached HEAD | Reset a branch while it was checked out | Check `git status` first; use `git switch` and not `checkout <sha>`. |
| `git gc`/repack: "Filename too long" (Windows) | Deep `node_modules` paths | `git config core.longpaths true` (still to do; see the backlog). The commits themselves were fine. |
| The Vite dev server kept serving an old version of a file edited by a script | Its file watcher missed the write (seen twice on Windows, both times after `sed -i`) | `touch` the file, or restart the dev server. The production build reads from disk and wasn't affected. |
| A modal dialog rendered as an inline strip at the side | Test Station's Bring-up prompt reused the class name `.ts-ask` of the Run page's pop-up, and the later rule won | Give each component its own class prefix (the pop-up is now `.ts-modal`). Grep `extra.css` for a class name before reusing it. |
| A new setting would have been undefined on benches saved before it | Saved benches are merged with the defaults one level deep (`{ ...defaultStation(), ...saved }`), so a new field inside an existing key (say `mains.clamp`) never gets its default | Add a new group of settings as a new top-level key (`Station.ac`), or merge that key's defaults by hand when loading. |
| The first Test Station shopping list bought parts for one fixture | The station is shared by many projects, and that wasn't stated anywhere | Split what's bought once (station, starting stock, storage) from what each project adds (its fixture), and size the meter for the largest board expected (`docs/playbook/station-hardware.md`). |
| The tour's card stayed off-screen | A `useEffect` reset its position after the `useLayoutEffect` had placed it (effects run after layout effects), and nothing re-ran the layout effect | Don't reset layout state in a later effect; let the layout effect own it (kit `Tour.tsx`). |
| A hover tip popped up on the Run page with nothing hovered | The page focuses the serial box itself, and inputs match `:focus-visible` even on programmatic focus | Show focus tips only after a Tab key press (kit `Tips.tsx`). |
| `innerText` didn't match "Relay board" in a browser check | `text-transform: uppercase` changes `innerText` | Match case-insensitively, or use `textContent`. |
| Testing the LAN path needed real instruments | The bridge only needs something speaking SCPI on a private address | A 15-line Node TCP server on 127.0.0.1:5555 that answers `*IDN?` and `:MEAS:VOLT?` exercises browser → bridge → socket end to end. |
| Serial devices had to be reconnected after every reload | Web Serial forgets open ports on reload, but `getPorts()` returns ones already allowed | Save each port's USB vendor and product id on connect and reopen by id. Two identical adapters (same ids) can't be told apart, so leave those for a click. |
| A pass rate was labelled "first-pass yield" | Retests of the same serial count as extra runs | First-pass yield is per board: its first completed run. Compute it from serials (`yieldOf` in Test Station's `history.ts`). |

## Deploy

| Symptom | Cause | Fix |
|---|---|---|
| The script printed the one-off deployment URL | It parsed the first URL printed | Prefer the `Aliased` line, then Production, then Preview. |
| The project name was taken on vercel.app | `learn-git.vercel.app` was already used globally | Vercel picked `learn-git-pi-six`. Rename it or add a domain in the dashboard. |
| Vercel couldn't resolve `@primer/kit` | Built from the app folder alone | Upload the prebuilt `dist/` instead (that's what the script does). |
