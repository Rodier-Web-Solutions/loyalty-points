# Rewards Box

A self-contained browser component: a box that SVG objects drop into from the center, tumble, and heap into a mound. Plain HTML + ES modules, Canvas 2D, Rapier 2D (WASM, from jsDelivr). No framework, no build step, no TypeScript.

`SPEC.md` is the source of truth for behavior.

## Run

```
npx serve .
```

Then open the printed URL (add `?debug` for FPS, body counts, landed/falling tint and the cursor circle). It also runs under WAMP at `http://localhost/Projects/loyalty-box/`. It must be served over HTTP; `file://` won't work, because ES modules and `fetch` need a server.

## Files

- `index.html`, `style.css`: "Rewards" heading, full-width box, "N Points" label, Replay button (shift-click = new seed), settings panel
- `config.js`: `DEFAULTS` (every tunable number) + `validate()` (merge, clamp, warn)
- `main.js`: loads `data/settings.json`, builds the settings panel, loads Rapier + sprites, runs the fixed-step loop, pointer wiring, resize rerun, `window.rewardsBox`
- `settings-form.js`: one editable field per JSON key (`images` + `imageSizes` share an image checkbox picker); highlights edits, resets, `read()` returns the edited settings
- `physics.js`: Rapier world, walls, spawn pacing and order, falling → landed groups, cursor bumper, settle check
- `renderer.js`: draws each body (`setTransform` + `drawImage`), back depth layer first
- `sprites.js`: fetches each SVG, fixes a missing width/height, rasterizes once per type
- `assets/`: `smiley.svg` and `boot.svg` (the default drop), `confetti.svg` (available), `pencil.svg` (built-in fallback, navy). Sizes are widths only; height follows each SVG's aspect ratio. List every asset in `IMAGE_OPTIONS` (`config.js`) with its starting width so it shows as a checkbox in the settings panel
- `data/settings.json`: the default settings; the source of truth (the page never writes to it)
- `README.md`: public overview (a rewards visual for loyalty programs, with a live settings panel), run and config basics

## Rules

- **Update `SPEC.md` every time a decision is made or a feature is added or changed.** Log decisions in its "Decisions log" section.
- Keep code simple and efficient. Small files, no dependencies besides Rapier, no per-frame allocation in hot loops beyond what Rapier's API forces.
- No hard-coded numbers: every tunable goes in `DEFAULTS` in `config.js` (and in the SPEC tables if user-facing).
- Physics is in meters (`pxPerMeter`), everything else is pixels; convert only at the physics/renderer boundary.
- Spawning happens per fixed physics step with the seeded RNG, so a given seed replays identically. Don't add `Math.random()` or frame-time-dependent logic to the simulation.
- To check behavior without the rAF loop (e.g. in a hidden browser), import `config.js`, `physics.js`, `sprites.js` and step `createSim(...)` manually.
