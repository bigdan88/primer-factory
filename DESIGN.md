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
| `--paper` | `#f5ecdc` | page background, with a 24px drafting grid |
| `--panel` | `#f9f3e8` | cards, panels, label tags |
| `--ink` | `#1e2744` | text, outlines, active states |
| `--ink-2` / `--ink-3` | muted inks | body copy / meta text |
| `--accent` | teal `#19a59a` | progress, callout dots, selected lesson |
| `--accent-2` | coral `#e4573d` | run/live state, editable code values |
| `--accent-3` | amber `#f2a93b` | notes, warnings, secondary meters |
| `--iso-ink` | `#161d36` | outline of every drawn object |

Dark mode swaps paper for deep navy and ink for cream. Illustrations keep their colours.

## Type

- **Display:** Fira Sans Condensed 600–700, UPPERCASE, letter-spacing 0.06–0.14em. Used for titles, tabs, labels and buttons.
- **Body:** Fira Sans 400–500, 13–14px.
- **Mono:** JetBrains Mono for code, numbers, the clock and readouts. Ligatures off, because beginners should see `<=`, not `≤`.

## Layout anatomy

```
┌──────┬──────────────────────────────────────────────┬───────────────────┐
│ rail │  LOGO  TITLE              [track ▭▭▭ 1/6]  date│                   │
│      │        EXPLORE · UNDERSTAND · BUILD       time │                   │
│  ⌂   ├──────────────────────────────────────────────┼───────────────────┤
│  📖  │                                              │ OVERVIEW│TAB│TAB  │
│  ≡   │        isometric stage                       │ title, summary,   │
│  ▶   │        (pan / zoom / rotate, labels)         │ bullets, controls │
│  ☾   │                                              ├───────────────────┤
│      │          [hint]  [⟲ ⟳ − + ⓘ ^]                │ TRY IT YOURSELF ▶ │
│credit├──────────────────────────────────────────────┴───────────────────┤
│      │ LESSONS  [thumb 1. ...] [thumb 2. ...] [thumb 3. ...]  ›          │
└──────┴──────────────────────────────────────────────────────────────────┘
```

Panels have 1px ink borders at 30% opacity, a 6px radius, a hairline highlight, and corner brackets on the info panel. Below 900px wide, everything stacks and the rail hides.

## Illustration rules (the iso engine)

- True isometric projection (30°). World units are whatever is natural for the subject (the Arduino primer uses millimetres). `SCALE = 4` px per unit.
- Everything is built from `box`, `cyl`, `line`/`wire`, `glow` and `label`. Text and patterns go on box tops as `decal`s.
- Faces shade automatically: top = base colour, left side −14%, right side −30%. Outlines are always `--iso-ink` at 0.9px.
- Use saturated but slightly dusty colours for objects (navy PCB `#2f4c97`, coral `#e5483a`, metal `#cdd2d9`). Keep the paper the only cream.
- Things that are *on* glow (`glow()`); things that are off are darker, never invisible.
- Interactive parts get `onClick` or `onPress` plus a `title`. The engine adds the hover highlight and pointer.
- Labels: 3–8 per scene, short UPPERCASE names, with a one or two line `detail`. Offset them (`dx`/`dy`) so leader lines don't cross.

## Voice

Second person, present tense, short sentences. Explain *why* before *how*. Name the real thing ("ATmega328P", "pull-down resistor") and then say what it does in plain words. No exclamation marks except in code.
