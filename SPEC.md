# Rewards Box — Component Spec

Dec 8, 2026 · @Jess Rodier

(Originally "Pencil Drop Box". Renamed to Loyalty Box, then to Rewards Box; see the Decisions log at the end for everything decided during the build.)

## Overview

Build a self-contained browser component: a full-width, 400 px tall box that objects drop into from the top center, hit the floor, tumble, and build up into a natural mound. The objects are any SVG images you list in the JSON settings, each with its own width (the height follows the SVG's aspect ratio); a 20 px wide navy pencil is the built-in fallback, and the demo settings drop 30 px smiley faces and 30 px work boots. JSON also controls the count (0 to 4,000), drop pacing, depth layers, and whether the cursor can deflect falling objects.

The finished build must run by opening `index.html` through a local static server (e.g. `npx serve .`) with no build step and no framework.

**Core goals**

- Objects look and move like rigid bodies: they rotate, roll, slide off each other, and heap into a mound, not a tower.
- Any number of SVG types, split evenly across the count and alternating as they fall.
- Each object reaches the floor 1 s after it spawns in an empty box (configurable).
- Small counts finish in about 2 s; large counts take longer but never past `maxDurationMs` (10 s).
- The cursor knocks falling objects aside; objects that have already landed ignore it.
- Stays smooth (target 60 fps, floor of 30 fps) at 4,000 objects on a mid-range laptop.
- Every number comes from JSON or `config.js` defaults, never hard-coded.

## Tech stack and file structure

Plain HTML + ES modules, Canvas 2D for drawing, and **Rapier 2D** (WASM) for physics. Rapier is chosen over Matter.js because it handles thousands of rigid bodies with sleeping and continuous collision detection; Matter.js gets sluggish past roughly 1,000 bodies.

- Load Rapier from a CDN as an ES module: `@dimforge/rapier2d-compat` (the `-compat` build inlines the WASM, so no bundler is needed). Pinned to **0.21.0** from `https://cdn.jsdelivr.net/npm/@dimforge/rapier2d-compat@0.21.0/dist/rapier.mjs`, loaded with a dynamic `import()` so a CDN failure can show an inline error.
- No framework, no build step, no TypeScript.

```
loyalty-box/
  index.html        # heading, box, points label, replay button, settings panel
  style.css
  config.js         # DEFAULTS for every key + validate()
  main.js           # loads JSON, wires physics + renderer, runs the loop
  physics.js        # Rapier world, walls, spawning, stepping, sleep checks
  renderer.js       # canvas setup, draws every body each frame
  sprites.js        # loads each SVG and rasterizes it to an offscreen canvas
  settings-form.js  # editable settings panel built from data/settings.json
  assets/
    pencil.svg      # fallback object (navy, 20 px wide → 20 × 5) when no images are set or none load
    smiley.svg      # smiley face, 30 px wide (30 × 30) in the demo settings
    boot.svg        # tan work boot with an orange sole tab, 30 px wide (30 × 21) in the demo settings
    confetti.svg    # solid orange BRUNT badge shape, no text (not in the demo settings)
  data/settings.json
  README.md         # what it is, how to run and configure it
  SPEC.md           # this file
  CLAUDE.md         # working notes for Claude
  .claude/launch.json  # local dev server (npx serve on port 5173)
```

**Run flow**

1. `main.js` fetches `data/settings.json`, merges it over the defaults, and validates it.
2. `sprites.js` loads every SVG in `images` in parallel and rasterizes each at its size; types that fail to load are dropped with a warning.
3. Rapier initializes; `physics.js` builds the floor and two side walls (open top).
4. A `requestAnimationFrame` loop spawns objects on schedule, steps physics at a fixed 1/60 s, and draws.
5. When every object has spawned and all bodies are asleep or frozen (or `settleTimeoutMs` has passed since the last spawn), the loop stops.

## JSON settings

The JSON file is the settings object. Only `count` is required; any other key overrides the matching default in `config.js`.

```json
{
  "count": 500,
  "boxWidth": "auto",
  "boxHeight": 400,
  "images": ["assets/smiley.svg", "assets/boot.svg"],
  "imageSizes": [30, 30],
  "depthLayers": 3,
  "spawnY": 0,
  "spawnSpread": 20,
  "fallTimeMs": 1000,
  "minDurationMs": 2000,
  "maxDurationMs": 10000,
  "msPerSqrtPencil": 300,
  "interactive": true,
  "cursorRadius": 10,
  "friction": 0.5,
  "restitution": 0.2
}
```

This is the shipped `data/settings.json`. `seed` is left out so each page load is a fresh random drop; add `"seed": 42` (any integer) to make every load identical.

| Key | Default | Rule |
| --- | --- | --- |
| `count` | required | Total objects across all images. Floor decimals; below 0 → 0; above 4,000 → 4,000 with a warning. Missing or non-numeric → inline error |
| `boxWidth` / `boxHeight` | `"auto"` / 400 px | Width: `"auto"` (fill the page width) or 100–4,000 px. Height: 100–2,000 px. An auto-width box reruns the same drop when the page is resized |
| `images` | `["assets/pencil.svg"]` | Array of SVG URLs, relative or absolute; 1–10 entries (extras dropped with a warning; empty → default) |
| `imageSizes` | `[20]` | One width in px per image, same order as `images`; 2–80. The height follows each SVG's own aspect ratio. An old `[width, height]` pair is still read, using only its width |
| `depthLayers` | 3 | 1–8 hidden depth slots objects can sit side by side in; 1 = flat 2D |
| `spawnY` | 0 | Spawn height as a fraction of box height from the top; 0 = the top edge, 0.5 = halfway down. 0–0.95 |
| `spawnSpread` | 20 px | Max random offset left or right of center at spawn. 0–1,000 |
| `fallTimeMs` | 1000 | Spawn to first floor impact in an empty box. 100–10,000 |
| `minDurationMs` | 2000 | Shortest total drop time. 0–60,000 |
| `maxDurationMs` | 10000 | Longest total drop time. 0–60,000; raised to `minDurationMs` if below it |
| `msPerSqrtPencil` | 300 | Pacing curve strength (see Spawn pacing). 0–10,000 |
| `spawnDurationMs` | none | If set, skips the formula and uses this exact total. 0–60,000 |
| `interactive` | true | Cursor deflects falling objects |
| `cursorRadius` | 10 px | Size of the invisible bumper around the pointer. 1–200 |
| `friction` / `restitution` | 0.5 / 0.2 | Lower friction = flatter, wider mound. 0–5 / 0–1 |
| `linearDamping` / `angularDamping` | 0.05 / 0.3 | 0–10 each |
| `seed` | random | Same seed = identical replay. Integer 0–4,294,967,295; the seed in use is logged to the console and shown in `?debug` |

**Advanced keys** (in `config.js`, overridable from JSON, not range-checked)

| Key | Default | Meaning |
| --- | --- | --- |
| `pxPerMeter` | 20 | Physics scale |
| `ccd` | true | Continuous collision detection while falling (switched off per body once it lands) |
| `solverIterations` | 4 | Rapier solver iterations |
| `stepHz` / `maxSubsteps` / `maxFrameMs` | 60 / 4 / 100 | Fixed step rate, substep cap per frame, frame-delta clamp |
| `spawnJitter` | 0.3 | ±30% on each spawn interval |
| `spawnSpin` / `spawnPush` | 3 rad/s / 30 px/s | Max random spin and sideways push at spawn |
| `spawnClearance` | 20 px | Gap kept between the pile top and the spawn line |
| `wallOverhang` / `wallThickness` | 200 / 50 px | Side walls rise this far above the box; wall/floor thickness |
| `cornerRadius` | 0.25 | Collider corner radius as a fraction of the object's short side |
| `packingFactor` | 0.6 | Used in the capacity estimate |
| `landedSpeed` | 15 px/s | A falling object slower than this (after 0.25 s) counts as landed |
| `freezeAfterMs` / `freezeSpeed` / `freezeSpin` | see config.js | A landed object below both speeds for this long becomes a fixed body (0 = never). See Performance |
| `resizeDebounceMs` | 250 | An auto-width box reruns this long after the page stops resizing |
| `settleTimeoutMs` | 8000 | Stop the loop this long after the last spawn even if some bodies are still awake |
| `maxImages` / `minSide` / `maxSide` | 10 / 2 / 80 | Limits for `images` and `imageSizes` |

**How images split the count**

- Each image type gets `floor(count ÷ n)` objects. The leftover (count mod n) goes one each to randomly chosen types, using the seeded RNG.
- Example: 250 across 3 images → 83 / 83 / 83, plus 1 extra to a random type.
- Spawn order alternates through the types round-robin (A, B, C, A, B, C…), skipping any type that has run out.
- `imageSizes` shorter than `images` (or an invalid entry): missing entries fall back to a width of 20 with a warning. Extra entries are ignored.
- The split happens over the types that actually loaded (failed images are dropped first).

**Validation**

- Out-of-range values clamp to the range and log one console warning each. Non-numeric values fall back to the default with a warning.
- Missing or malformed JSON: show an inline error message inside the box, no crash.
- Expose `window.rewardsBox.load(settings)` so the same object can be passed in directly instead of fetched, and `window.rewardsBox.replay(newSeed)` (same as the Replay button: reruns with the settings panel's current values).
- Validation warnings (clamped values, images that failed to load, capacity) are also listed under the settings panel, not just in the console.

## Physics and animation

Gravity is derived from the fall time, so changing `fallTimeMs` alone retimes the whole drop. Each object is a rigid rounded rectangle sized from its `imageSizes` width and the SVG's aspect ratio, colliding with the walls, floor, and other objects. For non-rectangular SVGs the collider is the bounding box, which is close enough at these sizes.

**Gravity from fall time**

```latex
g = \frac{2h}{t^2}
```

h is the distance from the spawn line to the floor: boxHeight × (1 − spawnY). With the defaults (spawning at the top edge), h = 500 px and t = 1 s, so g = 1,000 px/s². Rapier works in meters and is tuned for objects of roughly 0.1–10 m, so use 20 px = 1 m (a 20 px pencil is 1 m; g = 50 m/s²). Convert only at the physics boundary: everything outside `physics.js` (and the renderer reading positions) is pixels. The y axis points down, like the canvas.

Measured: with `count: 1` the first floor contact comes 1,017 ms after spawn.

**Body properties (starting values, tune by eye)**

| Property | Value | Why |
| --- | --- | --- |
| Restitution (bounce) | 0.2 (JSON) | A small hop on impact, not a rubber ball |
| Friction | 0.5 (JSON) | Sets the mound's slope: higher = steeper, lower = flatter |
| Linear damping | 0.05 | Calms jitter in big piles |
| Angular damping | 0.3 | Stops endless spinning |
| CCD | on while falling | Small, fast bodies otherwise tunnel through the floor; switched off once a body lands (`ccd`) |
| Collider | rounded rectangle | `roundCuboid` with corner radius = 25% of the short side (`cornerRadius`) |
| Sleeping | on | Settled pencils cost nearly nothing |
| Freezing | on | Landed objects that stay still for 400 ms become fixed bodies (see Performance) |

**Loop**

- Fixed physics step of 1/60 s with an accumulator; cap at 4 substeps per frame.
- Clamp frame delta to 100 ms so a backgrounded tab does not explode the sim on return.
- Time the sim can't catch up on (after hitting the substep cap) is dropped, so a slow machine plays the drop in slow motion instead of spiraling.
- Spawning runs inside the fixed physics step on sim time (not frame time), so the same seed always replays the same drop regardless of frame rate.

## Depth layers

The box behaves as if it has a little depth, so up to `depthLayers` pencils (default 3) can share the same spot side by side front-to-back, but it is drawn flat. Think of it as three panes of glass stacked tight: each pane has its own pile, and you look straight through all of them at once.

- Physics stays 2D in Rapier. Each pencil gets a random layer 0 to `depthLayers` − 1 at spawn.
- Pencils collide only with pencils in their own layer, via Rapier collision groups. Every pencil still hits the floor, walls, and cursor.
- Result: piles overlap and interleave visually, so pencils look like they rest partly on and between each other instead of forming one flat 2D stack.
- Draw order is back layer first, front layer last, so overlaps read correctly. No size change, blur, or shading by layer; it must look flat.
- Capacity multiplies by the layer count. With the demo images (30 × 30 smiley at 900 px², 30 × 21 boot at 630 px²) and 3 layers, a 1,000 px wide box holds roughly 940 (about 470 at 500 px wide, so 500 points shows the capacity notice on narrow screens); the capacity notice warns when the count is higher.
- `depthLayers: 1` gives a pure 2D pile.

**Collision group bits**

| Body | Membership | Collides with |
| --- | --- | --- |
| Walls and floor | `WALL` | everything (`0xFFFF`) |
| Pencil, layer n, falling | `LAYER_n` + `FALLING` | `LAYER_n`, `WALL`, `CURSOR` |
| Pencil, layer n, landed | `LAYER_n` + `LANDED` | `LAYER_n`, `WALL` |
| Cursor | `CURSOR` | `FALLING` |

On top of these collision groups, **solver groups** stop falling objects from pushing each other: a falling object only gets contact forces from walls, landed objects and the cursor. Falling-vs-falling contacts are still reported (and ignored), so the dense spawn stream never jams.

Rapier groups are 16-bit masks, so 3 state bits plus up to 8 layer bits fit comfortably. Bits: `WALL` 1, `FALLING` 2, `LANDED` 4, `CURSOR` 8, `LAYER_n` 16 << n.

## Spawn pacing

Total drop time grows with the square root of the count, clamped between a floor and a ceiling. Doubling the pencils adds about 41% more time instead of doubling it, so small runs are quick and big runs drizzle in.

```latex
duration = clamp(msPerSqrtPencil \cdot \sqrt{count},\ minDurationMs,\ maxDurationMs)
```

The spawn interval is duration ÷ count. With the defaults (300, 2,000, 10,000), the curve reaches the 10 s ceiling at about 1,100 pencils:

| Count | Total drop time | Pencils per second |
| --- | --- | --- |
| 1 | 2.0 s (floor) | under 1 |
| 10 | 2.0 s (floor) | 5 |
| 100 | 3.0 s | 33 |
| 500 | 6.7 s | 75 |
| 1,000 | 9.5 s | 105 |
| 2,000 | 10.0 s (ceiling) | 200 |
| 4,000 | 10.0 s (ceiling) | 400, about 7 per frame |

`spawnDurationMs` in JSON skips the formula entirely. Add ±30% jitter to each interval so the rhythm feels organic, and spawn from an accumulator so several objects can spawn in one frame.

The first object spawns at t = 0, so the last spawn comes a little before the total (10 objects: last spawn at about 1.6–1.8 s).

## Spawn position and the mound

Every object drops from a single point: the horizontal center of the box, `spawnY` of the way down (the top edge by default, so objects enter from the top). Dropping from one spot is what builds a mound: each new object lands on the peak and tumbles down whichever side it tips toward, like sand through an hourglass.

- **Position:** x = center ± random up to `spawnSpread` (20 px); y = boxHeight × `spawnY`. With the default `spawnY: 0` the object's center starts on the top edge, so it slides into view from above. The spawn height never varies unless the pile reaches the top (see below).
- **Start state:** random angle 0–360°, random spin ±3 rad/s, a small random sideways push of ±30 px/s, zero downward velocity.
- **Type order:** round-robin through the image types (see How images split the count), so types alternate as they fall.
- **Layer:** random from 0 to `depthLayers` − 1.

**Getting a mound, not a tower**

- The random angle, spin, and sideways push stop objects from landing neatly on top of each other.
- Moderate friction (0.5) lets objects slide off the peak until the slope holds them. This slope (the angle of repose) is what shapes the mound; raise friction for a steeper, pointier mound, lower it for a wider, flatter one.
- Low restitution (0.2) keeps bounces small so objects settle near where they land instead of scattering.
- Depth layers help too: three interleaved piles look like one fuller mound.
- Once the peak climbs to within 20 px of the spawn line, raise the spawn line with it (spawn y = min(default, peak top − 20 px)) so objects never spawn inside the pile.
- The peak top is tracked cheaply and deterministically: each time an object **freezes** (truly settled), its y minus half its diagonal is compared to the current peak. No per-frame scan of the pile. Only frozen objects count, so a mid-air contact (the cursor, a wall, a bounce) can never move the spawn line. With `freezeAfterMs: 0` the spawn line never moves.

## Cursor interaction

When `interactive` is true, the pointer acts as an invisible round bumper that falling pencils bounce off. Pencils that have landed ignore it completely. This is a small-to-medium lift, about 80–120 lines in `physics.js` plus pointer wiring, so it's in scope.

**How it works in Rapier**

1. A kinematic, **position-based** ball body with radius `cursorRadius` follows the pointer (position-based is the body type `setNextKinematicTranslation` works with; Rapier derives its velocity from the move, so a flick still sends objects sideways). `setNextKinematicTranslation` is called on every `pointermove`; the target persists across steps. On `pointerenter` the body is teleported so it doesn't sweep in from its old spot.
2. State groups (combined with the layer bits in Depth layers): `FALLING`, `LANDED`, `CURSOR`. The cursor collides only with `FALLING`.
3. Every pencil starts in `FALLING`. Turn on collision events for pencils and drain Rapier's `EventQueue` each step. When a falling pencil touches the floor, a wall, or any `LANDED` pencil, switch it to `LANDED` for good.
   - Catch-all: an object resting on another that was still falling when they first touched never gets a new contact event. So every 10 steps, any falling object older than 0.25 s and slower than `landedSpeed` (15 px/s) is also switched to `LANDED`.
4. A deflected pencil keeps falling under gravity and lands normally.
5. Use Pointer Events, so touch works too (`touch-action: none` on the canvas). On `pointerleave` / `pointercancel`, disable the cursor collider; re-enable it on `pointerenter`.

- With `?debug`, draw a faint circle at the cursor and tint falling (red) vs. landed (green) pencils.
- Once all pencils have landed and the loop stops, the cursor does nothing, as intended.

## Performance and box capacity

Object widths come straight from `imageSizes` and heights from each SVG's aspect ratio; nothing else auto-scales. With the demo images (30 px smiley, 30 px boot) and 3 depth layers, a 1,000 px wide box holds roughly 940 objects before the mound reaches the rim. A mound tops out sooner than a level pile, so treat the estimate as generous.

**Capacity estimate**

```latex
capacity \approx \frac{0.6 \cdot boxWidth \cdot boxHeight \cdot depthLayers}{average(width \cdot height)}
```

0.6 is a rough packing factor; the average is over the image types (a plain mean, since the count splits evenly). At startup, compute this and log one warning if `count` exceeds it. Example: the demo smiley (900 px²) and boot (630 px²) average 765 px², so a 1,000 × 400 box with 3 layers holds roughly 940.

**Overflow behavior**

- Invisible side walls extend 200 px above the box top so an overfull pile heaps up instead of spilling sideways.
- Anything above the rim is clipped by `overflow: hidden`.
- Any body that somehow escapes (y below the floor or x outside the walls) is removed from the world. Checked once per sim second.

**Keeping it fast**

- Rasterize each SVG once to an offscreen canvas at size × `devicePixelRatio` (one canvas per image type); each frame is just `setTransform` + `drawImage` per pencil.
- Skip drawing bodies still above the top edge.
- Read positions straight from Rapier each frame; no per-frame object allocation of our own (Rapier's `translation()` returns a small object, which is unavoidable).
- **Freeze settled objects.** Rapier only sleeps a whole island at once, and each layer's pile is one island that stays awake as long as objects keep landing on it, so at 4,000 objects the solver was simulating thousands of resting bodies every step (34 ms/step). Every 10 steps, any landed object that has stayed under `freezeSpeed` (20 px/s) and `freezeSpin` (1 rad/s) for `freezeAfterMs` (400 ms) becomes a fixed body for good. Only the pile's surface and the falling stream are simulated. Set `freezeAfterMs: 0` to turn it off.
- **Falling objects don't push each other** (solver groups; see Decisions log). Combined with freezing and baked rendering, the 4,000-object run measured: physics ~5 ms/step on average (worst ~14 ms), drawing ~3 ms, and 80–165 fps live on the dev machine.
- **Baked rendering:** frozen objects are drawn once into a per-layer cache canvas; each frame draws the caches back-to-front, with each layer's moving objects drawn right after its cache.
- Stop the rAF loop once all pencils have spawned and every body sleeps or is frozen, or after `settleTimeoutMs` (8 s) from the last spawn as a backstop against bodies that never quite sleep.
- Dev-only readout toggled by `?debug` in the URL: FPS, live bodies, awake bodies, sim time, first-landing time, seed.

## Images

Each entry in `images` is an SVG drawn at its `imageSizes` width; the height is width × the SVG's height ÷ width (from its `width`/`height`, or its viewBox when those are missing), so it is never stretched. `sprites.js` loads them all in parallel before the drop starts.

1. `fetch` the SVG text; if `width`/`height` are missing, copy them from the `viewBox`; make a Blob URL, set it as an `Image` `src`, and await `img.decode()`. If `fetch` is blocked by CORS, fall back to setting the original URL as `src` directly. An HTTP error or non-SVG response drops the type.
2. Draw it onto an offscreen canvas of width × `devicePixelRatio` by height × `devicePixelRatio`.
3. Store that canvas per type; the renderer draws it centered on the body with the body's rotation.

- **Failed load:** drop that type, warn once, and split the count across the types that loaded. If none load, fall back to the bundled `assets/pencil.svg`.
- **Other sites' SVGs:** drawing works without CORS (it only blocks reading pixels back, which this never does). The host still has to allow the request.
- **SVGs without width/height attributes:** some browsers decode them at 0 × 0. When fetching, read the `viewBox` and add `width`/`height` before decoding if they're missing.
- **Draw order:** back depth layer first, front last; within a layer, spawn order.
- **Fallback asset:** `assets/pencil.svg`, a pencil (pink eraser, silver ferrule, navy blue body, wood cone, graphite tip), 20 px wide → 20 × 5 px (4:1 viewBox, 40 × 10). Used when no `images` are set or none load; not in the demo settings.
- **Boot:** `assets/boot.svg`, a simple side view of a BRUNT wedge work boot (tan leather, dark laces and eyelets, brown welt, cream wedge sole with a 15 × 6 orange tab; 160 × 112 viewBox), 30 px wide → 30 × 21 in the demo. Its collider is the rounded bounding box.
- **Smiley:** `assets/smiley.svg`, a yellow smiley face (square), 30 px wide → 30 × 30 in the demo.
- **Confetti:** `assets/confetti.svg` (was `brunt-badge.svg`), the BRUNT logo badge as one solid orange shape (no wordmark, no ® mark; 1080 × 672 viewBox). Available, not in the demo settings; 30 px wide → 30 × 18.7.
- **Image options:** `IMAGE_OPTIONS` in `config.js` lists every SVG in `assets/` with the width it starts at when ticked (smiley, boot, confetti 30; pencil 20). The settings panel shows one checkbox per option. Add new assets there.
- **Box:** white background, no top or side borders, a 3 px navy bottom border as the floor, `overflow: hidden`. See Page layout.

## Config and edge cases

`config.js` exports `DEFAULTS` (every key in the JSON settings table plus the advanced keys) and `validate()`. Settings are merged as `{ ...DEFAULTS, ...json }`, then validated.

**Edge cases**

- `count: 0`: render the empty box and a "0 Points" label; no loop.
- `count: 1`: single pencil falls, bounces, settles; loop stops.
- `count` above box capacity: log the capacity warning, keep going (see Overflow behavior).
- Pointer outside the box: cursor collider is off.
- Replay button: tears down the world and reruns with the settings panel's current values and the same seed, or a new seed on shift-click.
- Rapier fails to load: show an inline error in the box.

## Page layout and settings panel

The page is a single column with `1rem` padding on the body.

1. **Heading:** "Rewards" as an `<h2>` above the box, bold and navy. The page `<title>` matches.
2. **Box:** spans 100% of the page width (inside the padding) via `boxWidth: "auto"`, 400 px tall. No top or side borders, only the navy floor line; the top corners are slightly rounded.
3. **Points bar:** under the box. Large, bold navy label that counts up as objects drop ("120 Points"), ending at the total ("500 Points"; "1 Point" when singular). Replay button on the right (shift-click for a new random drop).
4. **Settings panel:** a card below with one field for every key in `data/settings.json`, built by `settings-form.js`:
   - Numbers get number inputs, `true`/`false` gets a toggle switch, lists get comma-separated text, `images` and `imageSizes` share one image picker (below), anything else gets plain text (`boxWidth` takes `auto` or a number).
   - **Image picker:** `images` and `imageSizes` show as one Images field: a row per `IMAGE_OPTIONS` entry (plus any other URL the JSON lists) with a checkbox, a thumbnail, the name (from the file name) and a px width box. Rows the JSON lists start ticked with its widths; the rest start unticked at their option width, with the width box disabled. Replay sends the ticked images (JSON order first, then newly ticked ones) and their widths. Ticking none falls back to the default pencil with a notice.
   - Each field has a friendly label and a short hint. Keys without a friendly label use the key name.
   - Edited fields are highlighted and marked "edited". The Reset button shows how many fields changed ("Reset 3 changes") and restores the JSON values.
   - Replay (the main button, the panel's "Replay with these settings" button, or Enter in any field) reruns the drop with the panel's values and the current seed. A cleared field falls back to the `config.js` default.
   - Warnings from the last run appear at the bottom left of the panel.
5. **Source of truth:** `data/settings.json` is never written to. Edits live only in the page until reload. Reloading starts from the JSON again.

## Acceptance criteria

The build is done when every box below checks out in Chrome and Safari.

Status 2026-12-08: checked in Chrome on the dev machine (live page plus headless sim runs). **Safari not tested yet.** Cursor deflection was checked by driving the sim's cursor in code, not by hand.

- [x] `npx serve .` then opening the page runs the animation with no console errors
- [x] With no `images` set, pencils fall; with 3 SVGs and widths `[15, 6, 10]`, all three appear at those widths with their own aspect ratios
- [x] With 3 images and `count: 250`, the types split 83 / 83 / 84 (or similar) and alternate as they fall
- [x] Objects spawn at the top center and build a mound with sloped sides, not a tower
- [x] With `count: 1`, the object first touches the floor 1 s ± 50 ms after spawning
- [x] 10 objects finish spawning in about 2 s; 4,000 take the full `maxDurationMs` (10 s)
- [ ] Same-layer objects never overlap; different layers visibly interleave; `depthLayers: 1` gives one flat pile
- [x] Moving the cursor into the stream deflects falling objects; moving it through the mound does nothing
- [x] 0, 1, 10, 250, 1,000, and 4,000 all run without errors; 4,000 holds at least 30 fps (`?debug`)
- [x] A broken image URL drops that type with a warning instead of breaking the run
- [x] The loop stops after everything settles; Replay reruns the identical drop with the same seed
- [x] Bad JSON shows an error message in the box instead of a blank page

## Open questions

Each has a default in place, so the build can start without answers.

1. **Embedding:** standalone page only, or also a drop-in `<rewards-box>` web component for other sites? *Current default: standalone page only.*
2. **Data source:** always a local `data/settings.json`, or will settings come from an API URL later? *Current default: local file, plus `window.rewardsBox.load(settings)` for passing settings in from code.*

## Decisions log

Newest last. Every decision or feature change gets a line here.

- **2026-12-08** Project renamed from "Pencil Drop Box" to **Loyalty Box**. Folder `loyalty-box/`, global `window.loyaltyBox`, console prefix `[loyalty-box]`.
- **2026-12-08** Default object is `assets/pencil.svg` at **10 × 3 px** (replaces the 15 × 4 `pencil-nub.svg`). Fallback size for missing `imageSizes` entries is `[10, 3]`.
- **2026-12-08** Added `assets/smiley.svg` (drawn at **5 × 5 px**). The shipped `data/settings.json` drops 500 objects split between the pencil and the smiley; `seed` is left out so each load is random.
- **2026-12-08** Rapier pinned to `@dimforge/rapier2d-compat@0.21.0` on jsDelivr, loaded with dynamic `import()` so a CDN failure shows an inline error.
- **2026-12-08** Cursor uses a **position-based** kinematic body (the spec said velocity-based, but `setNextKinematicTranslation` is the position-based API). It still imparts momentum.
- **2026-12-08** Missing or non-numeric `count` shows an inline error (it's the one required key). Other non-numeric values fall back to defaults with a warning. Ranges added for every numeric key (see JSON settings table).
- **2026-12-08** Spawning runs per fixed physics step on sim time, so a seed replays identically (verified: two runs with the same seed produce bit-identical positions).
- **2026-12-08** Landing detection: contact events (as specced) plus a catch-all that lands any "falling" object that has nearly stopped (e.g. one resting on the cursor). (Superseded 2026-12-09: only frozen objects raise the spawn line.)
- **2026-12-08** **Falling objects pass through each other** (Rapier solver groups: contacts are reported but no forces). At 400 spawns/s, objects spawned with zero downward speed overlapped the ones spawned a frame earlier, shoved each other upward and clogged the top of the box. Once landed, objects collide normally within their layer.
- **2026-12-08** **Freezing:** landed objects still for 400 ms become fixed bodies. Each layer's pile is one Rapier island that can't sleep while objects keep landing on it; freezing cut the worst 4,000-object step from ~34 ms to ~17 ms (then to ~14 ms, ~5 ms average, with pass-through falling). Tunable via `freezeAfterMs` / `freezeSpeed` / `freezeSpin`; `freezeAfterMs: 0` disables it.
- **2026-12-08** **Baked rendering:** frozen objects are drawn once into a per-layer cache canvas. A frame is then one `drawImage` per layer plus the moving objects, keeping back-to-front layer order. Cut 4,000-object draw time from ~10 ms to ~3 ms.
- **2026-12-08** CCD is on only while falling; it's switched off per body on landing (`ccd` key).
- **2026-12-08** Loop also stops `settleTimeoutMs` (8 s) after the last spawn as a backstop, in case a few bodies never quite sleep.
- **2026-12-08** Count label reads "N objects" (not "pencils") because the object types are configurable.
- **2026-12-08** Added `CLAUDE.md` (working notes) and `.claude/launch.json` (`npx serve` on port 5173).
- **2026-12-09** Pencil is now **navy blue** (#1b2a5e body, #2c4189 highlight) and **20 × 5 px**; its SVG was redrawn on a 40 × 10 viewBox to match the 4:1 shape. Smiley is now **10 × 10 px**. Default `imageSizes` and the fallback size are `[20, 5]`.
- **2026-12-09** Objects always drop from the **top center**: `spawnY` default is now **0** (was 0.5). Gravity rederives to 1,000 px/s², so first floor contact is still 1,017 ms after spawn.
- **2026-12-09** Fixed the spawn height drifting upward: the pile-top tracker used to count any contact landing, including objects that stopped mid-air on the cursor or brushed a wall, which raised the spawn line for the rest of the run. Now only frozen objects count. Verified: every spawn starts at the top edge, with or without the cursor parked in the stream.
- **2026-12-09** Page redesign: "BRUNT Crew Rewards" `<h2>` heading; box is full page width (new `boxWidth: "auto"`, the new default) and **400 px** tall (new default `boxHeight`); no top or side borders, navy floor line; `1rem` page padding; bold, large "N Points" label replaces "N objects" and counts up during the drop.
- **2026-12-09** Settings panel: every key in `data/settings.json` is an editable field (`settings-form.js`). Edits are highlighted, can be reset, and apply on Replay. The JSON file stays the untouched source of truth.
- **2026-12-09** `boxWidth` max raised to 4,000 px so wide screens can fill the page. An auto-width box reruns the same drop (same seed) after a resize (`resizeDebounceMs`). `scrollbar-gutter: stable` stops a scrollbar appearing from triggering a rerun.
- **2026-12-09** `validate(input, autoWidth)` now resolves `"auto"` and returns its warnings in `cfg.warnings`; the page lists them under the settings panel.
- **2026-12-09** Heading renamed from "BRUNT Crew Rewards" to "Loyalty Rewards" (page `<title>` too), so the demo is brand-neutral.
- **2026-12-09** Added `assets/brunt-badge.svg`: the BRUNT logo badge as one filled orange shape, without the wordmark or ® mark. Available as an image; not added to the default settings.
- **2026-12-09** Default drop is now the smiley (10 px) and the BRUNT badge (20 px). The pencil leaves the demo settings but stays the built-in fallback asset.
- **2026-12-09** `imageSizes` is width-only: one number per image (e.g. `[10, 20]`), and the height follows each SVG's aspect ratio. Old `[w, h]` pairs still load, using the width. The settings field is now "Image widths".
- **2026-12-09** The Images field's hint lists every available asset path (`IMAGE_OPTIONS` in `config.js`).
- **2026-12-09** Added `assets/boot.svg`, a simple BRUNT work boot with the orange sole tab. It replaces the smiley in the default drop at 16 px wide (boot + badge); the smiley stays available. Capacity with the defaults is now roughly 2,100.
- **2026-12-09** Boot's orange sole tab enlarged (9.5 × 3.5 → 15 × 6 in its viewBox). Default widths are now **30** for both the boot and the badge. Capacity with the defaults drops to roughly 1,200 in a 1,000 px wide box (about 600 at 500 px), so 500 points still fit on normal screens.
- **2026-12-16** Images are now picked with checkboxes: one row per available image with its own width box, replacing the comma-separated Images and Image widths fields. The JSON keeps `images` + `imageSizes`.
- **2026-12-16** `assets/brunt-badge.svg` renamed to `assets/confetti.svg`.
- **2026-12-16** Default drop is the smiley and the boot, both 30 px wide. Capacity is roughly 940 in a 1,000 px wide box (about 470 at 500 px).
- **2026-12-16** "Loyalty" renamed to "Rewards": project name Rewards Box, heading and page title "Rewards" (not "Rewards Rewards"), global `window.rewardsBox`, console prefix `[rewards-box]`, launch config `rewards-box`. The folder `loyalty-box/` and the GitHub repo keep their names.
- **2026-12-16** Added `README.md`: presents the project as a rewards visual for loyalty programs whose demo page lets visitors adjust the whole experience, plus run and config basics.
