# The iso engine

`packages/kit/src/iso.ts` (geometry, sorting) and `IsoView.tsx` (rendering, camera, grid). There's no WebGL and no 3D library: a scene is a list of primitives projected to 2D SVG polygons.

## World and projection

- World units are roughly **millimetres**. x runs right-and-down the screen, y runs left-and-down, and z is up.
- `project([x,y,z])` uses the classic 2:1 isometric projection at `SCALE = 4` px per unit.
- Rotation happens in plan only (about z), in quarter turns `k`. Fractional `k` is allowed (Q/E step by `STEP = 0.5`, i.e. 45°), so the camera can turn smoothly. `rotatePlan` has an integer fast path; `footprint` returns a box's 4 rotated corners.
- `pivot` defaults to the centre of all solids (`defaultPivot`).

## Primitives

| Builder | Makes | Notes |
|---|---|---|
| `box(x,y,z,w,d,h, fill, extra)` | cuboid | `top: Decal[]` for text and rects on the top face; `flat` skips side shading (use it for emissive parts) |
| `cyl(x,y,z,r,h, fill, extra)` | upright cylinder | (x,y,z) is the centre of the bottom disc; `decals` on the top |
| `line(pts, color)` | polyline | `layer: "base"` sorts with solids |
| `wire(pts, color)` | outlined, overlay line | drawn after all solids, so it never hides |
| `arcWire(a, b, color, lift)` | wire with a lifted middle | jumper wires |
| `glow(at, r, color, intensity)` | radial light | LEDs; intensity 0 is invisible |
| `label(at, text, detail)` | callout tag | also feeds the Components flyout |

Every prim takes `key` (identity for motion) and, if interactive, `onClick`, `onPress(down)` and `title`.

## Shading

Box sides are shaded by their face normal after rotation: `-(0.14·ny² + 0.3·nx²)` darkening via `shade(hex, amt)`. Because the normal is computed per frame, faces shade continuously while the camera turns. Only faces facing the viewer are drawn.

## Depth sorting

`sortSolids` builds a "must draw before" graph from AABB overlaps in screen space and topologically sorts it. "Behind" is decided with **world** AABBs and the view direction `viewDir(k)`, not rotated plan boxes: at 45° rotated boxes grow and overlap, which made the old test draw parts in the wrong order. An axis whose view component is about 0 is skipped. If there's a cycle (two boxes that interpenetrate), it falls back to drawing the node with the **fewest remaining dependencies** first, breaking ties by depth key.

> Lesson learned: cycles mostly come from parts that intersect. Keep parts from overlapping, and never let anything go below the floor; the motion engine guarantees that for drops. See [../learnings.md](../learnings.md).

## IsoStage (camera, grid, interaction)

`IsoStage` wraps `IsoView` with:

- **Camera smoothing.** The viewBox and rotation ease exponentially toward their targets. Dragging snaps.
- **Fly-to.** `focus` (a label's text) zooms in on the label; `hot` highlights it.
- **Turntable.** After 5 s idle the scene turns 45° every 3.5 s.
- **Reserve.** `reserve=[w, h]` marks a top-right box covered by an overlay (the live scope). `place()` fits the scene left of it or below it when that keeps at least 55% of the full-stage zoom, otherwise it uses the whole stage.
- **Floor grid.** World-space lines at the floor z (the lowest solid `z0`). Cell size comes from `primer.grid` (default 10), with a major line every 5 cells. It fades out with a radial gradient. Because it's in world space, it rotates and stays aligned with the models, with 45° slants exactly like the parts.
- **Keys.** Arrows/WASD pan, +/- zoom, Q/E rotate, 0 reset. Key handlers ignore events from inputs and buttons (`e.target instanceof Element && e.target.closest(...)`).

`frameOf(scene, rot)` and `fitBox` compute the bounding view; `PAD = 60` px.

## Tips for scene authors

- Build the scene from small part functions (`parts.ts`) that take an anchor. Don't scatter numbers through the lessons.
- Put boards on a slab, and set the slab z to 0 so the floor grid sits under it.
- Use `layer: "overlay"` for long wires that cross many parts. Use base lines for short legs and pins that must sort correctly.
- Keep labels to 3–8 per scene, and point them at something physical.
