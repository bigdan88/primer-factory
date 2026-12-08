# Presenting with a primer

A primer *is* the slide deck: each lesson is a section, and the scene is the visual.

## Before the talk

- [ ] Deploy the latest build and open the **live URL**, or run it locally with `npm run dev -w apps/<slug>` if the venue Wi-Fi is doubtful. A built `dist/` folder also works from any static server.
- [ ] Settings (⚙ in the rail):
  - **Dark mode** for dim rooms and projectors.
  - **Turntable** on if the screen will sit idle while you talk (it turns 45° every few seconds).
  - **Callout labels** on.
  - **Reduce motion** off.
- [ ] Browser full screen (F11) and zoom set so the code is readable from the back. The layout is designed for 1280px and wider.
- [ ] Reset progress (Settings → Reset progress) if you want the ticks to appear live.
- [ ] Click through every lesson once. The first visit to a lesson plays its build animation, so rehearse it.

## Keys

| Key | Does |
|---|---|
| `PgDn` / `PgUp` (clicker) or `]` / `[` | next / previous lesson |
| `R` | run or stop the current lesson |
| `Q` / `E` | rotate the scene 45° (two presses = a quarter turn; odd steps give a straight-on, orthogonal view) |
| `+` / `-`, `0` | zoom, reset the view |
| `W A S D` / arrows | pan |
| `Esc` | close a flyout |

Most presentation clickers send PageUp/PageDown, so they work with no setup.

## Moves that land well

- **Arrive, pause, explain.** Changing lesson plays the build: shared parts stay, new parts drop in, wires draw, and labels arrive last. Talk over the drop and point once the labels are in.
- **Point with Components.** Open ▣ Components and click a part: the camera flies to it and its tag lights up. That's better than a laser pointer on a projector.
- **Run and narrate.** For step-through lessons (git), each command takes 1.3 s. Read the command out loud as its line lights up in the code.
- **Change a value live.** Click a coral chip in the code (resistor, colour, branch name). The chip flashes and the scene updates. Ask the room to predict first.
- **Rotate to reveal.** `Q` turns the scene smoothly by 45°. Use it when something hides behind another part, or press it once to look at a board straight on.
- **Live scope.** Lessons with signals show a scope over the top-right of the stage. Each trace is tagged (`TP1`, `I1`…) to match a test-point pin in the scene, which also shows its live reading. Hide it with the scope's own button or in Settings → Live scope; the scene re-centres either way.

## As a self-paced tutorial

Share the live URL. Progress (ticks) is saved in the browser. Each lesson has its own link (`/#blink`, `/#merge`), so you can link a specific step from a doc or a chat.
