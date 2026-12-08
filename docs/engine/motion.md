# The motion engine

`packages/kit/src/motion.ts`. This is the reason the primers feel alive. **Lessons never animate.** They return the scene as it should look now, and the `Motion` class diffs it against the previous one and tweens the difference.

```ts
const m = new Motion();
m.update(prims, epoch, now);       // on every new scene; epoch = lesson id
const { prims, busy } = m.frame(now); // every animation frame
m.speed = 0;                       // reduced motion: snap everything
```

`IsoStage` does all this for you. You only need the rules below to get good animation out of a lesson.

## Matching: what counts as "the same part"

1. **`key`**: an explicit identity. Use it for anything that *moves between states*: a commit, a HEAD tag, a file card, a token. Keyed prims glide (520 ms, ease in-out).
2. **Inside one lesson**: unkeyed prims are matched by their order within their type. A lesson's structure rarely changes, only its values do.
3. **Across lessons** (a new epoch): unkeyed prims are matched by **exact geometry** (`sig`, rounded to 0.1). The board that two lessons share stays put while everything else rebuilds around it.
4. Labels are matched by text, and glows by geometry.

## Enter, exit, move

| Event | Animation |
|---|---|
| New solid | **drop**: falls 30 units, lands, and does a small hop (`dropHeight`). It never goes below its resting z. |
| New long line / wire | **draw**: reveals from its first point (`fx.reveal`) |
| New short base line (< 14 units: legs, pins) | drops with its part |
| New glow | fade |
| New label | fade and lift, *after* everything else |
| Removed line | retracts |
| Removed solid | lifts and fades (300 ms) |
| Matched but moved | glides (520 ms) |

## Choreography on a fresh epoch

- Drops sweep across the table as a **wave** sorted by x+y: delay `lead + wave×320` ms.
- Wires draw from `420 + wave×260`.
- Labels arrive at `820 + 60·i`.
- `lead` is 140 ms when something is exiting, so exits start first.

## Bursts

A change that arrives within **140 ms** of the previous one (a running simulation, a dragged slider) is applied immediately. That keeps Run smooth and stops a queue of animations from piling up.

## Recipes

- **Step-through commands** (git): give every commit `key: "c:"+id` and the HEAD tag `key: "head"`. Each `play()` step adds a commit, which drops, and the tag glides to it.
- **Value changes** (LED colour, resistor): no keys needed. Order matching keeps the part in place, and only its fill changes.
- **Something that should *travel*** (a file moving from working dir to staging): give it the same key in both states.
- **Don't** generate random ids per render. Keys must be stable, or everything rebuilds every frame.
