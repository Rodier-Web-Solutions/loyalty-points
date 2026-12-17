# Rewards Box

A drop-in rewards visual for loyalty programs. Instead of showing a points balance as a plain number, Rewards Box drops one object into a box for every point. The objects tumble and pile up into a mound while a "N Points" counter counts up alongside them.

This demo page also has a settings panel, so visitors can shape the whole experience live. They can pick which images drop and how big they are, and change the point count, box size, pacing, physics and interactivity. Pressing Replay shows the result.

## Features

- **Real physics:** objects bounce, roll and settle naturally (Rapier 2D, WebAssembly)
- **Any images:** pick from the bundled SVGs (smiley, boot, confetti, pencil) or point it at your own
- **One object per point:** handles 0 to 4,000 points, with pacing that keeps big balances quick
- **Interactive:** move the cursor through the stream to knock falling objects aside
- **Live settings panel:** every setting is editable on the page. Edits are highlighted and can be reset, and `data/settings.json` stays the untouched source of defaults
- **Replayable:** the same seed replays the exact same drop; shift-click Replay for a new one
- **Fast:** stays smooth with thousands of objects, and needs no framework or build step

## Run it locally

It has to be served over HTTP (opening the file directly won't work):

```
npx serve .
```

Open the printed URL. Add `?debug` to show FPS, body counts and the cursor's hit area.

## Configure it

Default settings live in [`data/settings.json`](data/settings.json). Only `count` is required, and anything else overrides the defaults in [`config.js`](config.js):

```json
{
  "count": 500,
  "images": ["assets/smiley.svg", "assets/boot.svg"],
  "imageSizes": [30, 30]
}
```

`imageSizes` sets each image's width in px, and the height follows the image's own shape. A host page can also drive the box from code:

```js
// e.g. a customer's real balance; keys left out use the built-in defaults in config.js
window.rewardsBox.load({ count: 1200, images: ['assets/boot.svg'], imageSizes: [30] });
window.rewardsBox.replay(true); // rerun the settings panel's values with a new random seed
```

## Learn more

[`SPEC.md`](SPEC.md) covers every behavior, setting and range, plus a log of the design decisions.
