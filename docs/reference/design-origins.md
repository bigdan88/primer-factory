# Where the look came from

The primer format was inspired by an existing collection of interactive isometric primers (an Arduino one in particular). We studied *how* it works and rebuilt the ideas from scratch, with our own code, palette, logos and names. Never copy another site's branding, logos or text.

## Ideas we took (as ideas)

- **An isometric illustration as the hero.** It's calm, technical and toy-like. Flat colours, ink outlines, gentle side shading.
- **A left rail** with lessons, components, glossary and settings, collapsible to icons, opening into flyouts.
- **A grid aligned with the models.** The floor grid lives in the same space as the parts, so its lines run at the same 45° slants.
- **Scenes that build themselves.** Parts drop in, wires draw, and labels arrive last; moving to the next step animates only what changed.
- **Code beside the scene** with clickable values, so changing a number changes the picture.
- **Short lessons** with a summary, three bullets, a Run button, and a console.

## What we did differently

- A reusable **kit**, so new subjects (git, and next ones) get the whole shell, engine and motion for free.
- **Presenter mode** through keys: clicker-friendly PageUp/PageDown, R to run, Q/E to rotate.
- **Abstract subjects**: git is drawn as a table of objects (trays, discs, tags) instead of hardware.
- **One-command deploy** to Vercel per primer.

See [../../DESIGN.md](../../DESIGN.md) for the actual tokens and rules.
