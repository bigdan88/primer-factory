# Primer factory

A factory for **primers**: interactive apps for learning a subject from scratch by doing it. Every primer shares one design language (see [DESIGN.md](DESIGN.md)): drafting-paper backgrounds, ink-outlined isometric drawings, live code you can tweak, and a lesson strip.

| App | What it teaches |
|---|---|
| [apps/learn-arduino](apps/learn-arduino) | Arduino basics in 6 lessons: the board, blink, buttons, knobs, PWM fades, Serial |
| [apps/learn-git](apps/learn-git) | Git basics in 6 lessons: the three areas, history, branches, merging, undoing, remotes |

## Quick start

```bash
npm install
npm run dev            # runs learn-arduino on http://localhost:5173
```

## Make a new primer

```bash
npm run new -- learn-git "Learn Git"
npm install
npm run dev -w apps/learn-git
```

Then follow the checklist in [CLAUDE.md](CLAUDE.md).
