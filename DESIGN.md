# Design language

Every app in this factory is a **primer**: a one-screen, hands-on course where you learn a subject by poking at an illustrated model of it. The look is a technical sketchbook: warm drafting paper, navy ink, and isometric drawings that move when you change the code.

The tokens live in [packages/kit/src/styles.css](packages/kit/src/styles.css). Apps should not redefine them.

## Principles

1. **Learn by doing.** Every lesson has something to click, hold, drag or run. If a lesson only has text, it isn't finished yet.
2. **One idea per lesson.** Title it as a verb ("Blink an LED", "Push a button"), not as a topic.
3. **The drawing is the explanation.** Labels sit on the parts themselves. Hovering a label gives the one-line "why".
4. **Code and picture stay in sync.** Values in the code (orange dashed chips) are the same values the scene uses. Changing one changes the other.
5. **Calm, not cute.** Flat colours, ink outlines and no gradients except glows. Motion only when something is actually happening.

## Palette

| Token | Light | Use |
|---|---|---|
| `--paper` | `#f5ecdc` | page background, with a soft vignette |
| `--panel` | `#f9f3e8` | cards, panels, label tags |
| `--ink` | `#1e2744` | text, outlines, active states |
| `--ink-2` / `--ink-3` | muted inks | body copy / meta text |
| `--accent` | teal `#19a59a` | progress, callout dots, selected lesson |
| `--accent-2` | coral `#e4573d` | run/live state, editable code values |
| `--accent-3` | amber `#f2a93b` | notes, warnings, secondary meters |
| `--iso-ink` | `#161d36` | outline of every drawn object |
| `--grid-line` | warm brown, faint | the iso floor grid under the scene |

Dark mode swaps paper for deep navy and ink for cream. Illustrations keep their colours.

## Type

- **Display:** Fira Sans Condensed 600–700, UPPERCASE, letter-spacing 0.06–0.14em. Used for titles, tabs, labels and buttons.
- **Body:** Fira Sans 400–500, 13–14px.
- **Mono:** JetBrains Mono for code, numbers, the clock and readouts. Ligatures off, because beginners should see `<=`, not `≤`.

## Layout anatomy

```
┌──────┬──────────────────────────────────────────────┬───────────────────┐
│ rail │  LOGO  TITLE              [track ▭▭▭ 1/6]  date│                   │
│  ›   │        EXPLORE · UNDERSTAND · BUILD       time │                   │
│  ⌂   ├──────────────────────────────────────────────┼───────────────────┤
│  📖  │                                              │ OVERVIEW│TAB│TAB  │
│  ▣ 3 │        isometric stage on an iso floor grid  │ title, summary,   │
│  ▶   │        (pan / zoom / rotate, labels)         │ bullets, controls │
│  ≡   │                                              ├───────────────────┤
│  ⚙   │                                              │                   │
│      │          [hint]  [⟲ ⟳ − + ⓘ ^]                │ TRY IT YOURSELF ▶ │
│credit├──────────────────────────────────────────────┴───────────────────┤
│      │ LESSONS  [thumb 1. ...] [thumb 2. ...] [thumb 3. ...]  ›          │
└──────┴──────────────────────────────────────────────────────────────────┘
```

Panels have 1px ink borders at 30% opacity, a 6px radius, a hairline highlight, and corner brackets on the info panel. Below 900px wide, everything stacks and the rail hides.

The rail is a collapsible menu: Home, Lessons, Components, Run, Glossary, Settings. The `›` button widens it over the stage to show labels. Lessons, Components, Glossary and Settings open as flyouts beside the rail.

- **Components** lists the scene's callout labels. Clicking one flies the camera to it and highlights its tag.
- **Settings** toggles labels, the floor grid, turntable, reduce motion and dark mode, and can reset progress. Settings are stored per primer.

## Motion

Motion is what makes a primer feel alive, and it is also how a change gets explained: the learner sees *what* moved. The kit does all of this; lessons only describe the end state of each scene.

- **Lesson change.** Parts shared by both scenes stay put. Old wires retract and old parts lift away. New parts drop in with a small hop, sweeping across the table back to front. Wires and long lines then draw themselves from their first point, and the callouts fade in last.
- **Within a lesson.** A part with a `key` glides to its new place. Examples are a commit disc, a branch tag moving to a new commit, a file card, or a label following the newest commit. New parts drop in and removed parts lift away. Changes that arrive in quick succession, such as a running simulation or a slider being dragged, apply instantly, so simulations are never smeared.
- **Camera.** Zoom, pan, reset, fly-to and Q/E rotation ease into place. Q/E turn 45°, so every other stop is a straight-on orthogonal view. Rotation passes through real in-between angles.
- **Live scope overlay.** A lesson's `scope` draws over the stage's top-right corner and the camera fits the scene into the space beside or below it. Traces use `SCOPE_COLORS` and carry a `tp` tag; the matching test point in the scene (`Label.tone`, `Label.value`) uses the same colour and shows the live value. Voltage traces are green/coral, currents amber/cyan.
- **Interface.** Tab content rises in, bullets stagger, editable code values flash when they change, and a lesson card hops when it is first completed.
- **Reduce motion** (a setting, which defaults to the OS preference) turns all of it into instant changes.

Presenter keys: `PgDn`/`PgUp` (what clickers send) or `]`/`[` move between lessons, `R` runs or stops, `Q`/`E` rotate and `0` resets the view.

## Illustration rules (the iso engine)

- True isometric projection (30°). World units are whatever is natural for the subject (the Arduino primer uses millimetres). `SCALE = 4` px per unit.
- Everything is built from `box`, `cyl`, `line`/`wire`, `glow` and `label`. Text and patterns go on box tops as `decal`s.
- Faces shade automatically: top = base colour, left side −14%, right side −30%. Outlines are always `--iso-ink` at 0.9px.
- Use saturated but slightly dusty colours for objects (navy PCB `#2f4c97`, coral `#e5483a`, metal `#cdd2d9`). Keep the paper the only cream.
- Things that are *on* glow (`glow()`); things that are off are darker, never invisible.
- Interactive parts get `onClick` or `onPress` plus a `title`. The engine adds the hover highlight and pointer.
- Labels: 3–8 per scene, short UPPERCASE names, with a one or two line `detail`. Offset them (`dx`/`dy`) so leader lines don't cross. They double as the Components list.
- Give a prim a `key` when the same object can move between states (see Motion). Everything else is matched automatically.
- Nothing may sit below the floor it rests on, even mid-animation. The depth sort assumes that solids don't intersect.

## Voice

Second person, present tense, short sentences. Explain *why* before *how*. Name the real thing ("ATmega328P", "pull-down resistor") and then say what it does in plain words. No exclamation marks except in code.
