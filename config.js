// Defaults for every setting. data/settings.json (or rewardsBox.load()) overrides any key.
export const DEFAULTS = {
  count: null, // required
  boxWidth: 'auto', // 'auto' = fill the width of the page
  boxHeight: 400,
  images: ['assets/pencil.svg'],
  imageSizes: [20], // px width per image; height follows each SVG's aspect ratio
  depthLayers: 3,
  spawnY: 0, // top edge of the box
  spawnSpread: 20,
  fallTimeMs: 1000,
  minDurationMs: 2000,
  maxDurationMs: 10000,
  msPerSqrtPencil: 300,
  spawnDurationMs: null, // null = use the sqrt pacing formula
  interactive: true,
  cursorRadius: 10,
  friction: 0.5,
  restitution: 0.2,
  linearDamping: 0.05,
  angularDamping: 0.3,
  seed: null, // null = random per load

  // Advanced knobs (also overridable, not range-checked)
  pxPerMeter: 20,
  ccd: true, // on while falling, switched off once landed
  solverIterations: 4,
  stepHz: 60,
  maxSubsteps: 4,
  maxFrameMs: 100,
  spawnJitter: 0.3, // ±30% per spawn interval
  spawnSpin: 3, // rad/s
  spawnPush: 30, // px/s sideways
  spawnClearance: 20, // px kept between the pile top and the spawn line
  wallOverhang: 200, // px the side walls extend above the box
  wallThickness: 50,
  cornerRadius: 0.25, // fraction of an object's short side
  packingFactor: 0.6,
  landedSpeed: 15, // px/s: a falling object this slow counts as landed
  freezeAfterMs: 400, // a landed object still this long becomes a fixed body (0 = never)
  freezeSpeed: 20, // px/s
  freezeSpin: 1, // rad/s
  settleTimeoutMs: 8000, // stop the loop this long after the last spawn even if bodies still twitch
  resizeDebounceMs: 250, // an auto-width box reruns this long after the page stops resizing
  maxImages: 10,
  minSide: 2,
  maxSide: 80,
};

// Every SVG in assets/, shown as a checkbox in the settings panel. width = px used when it's first ticked.
export const IMAGE_OPTIONS = [
  { url: 'assets/smiley.svg', width: 30 },
  { url: 'assets/boot.svg', width: 30 },
  { url: 'assets/confetti.svg', width: 30 },
  { url: 'assets/pencil.svg', width: 20 },
];

// key: [min, max, integer?]
const RANGES = {
  count: [0, 4000, true],
  boxWidth: [100, 4000],
  boxHeight: [100, 2000],
  depthLayers: [1, 8, true],
  spawnY: [0, 0.95],
  spawnSpread: [0, 1000],
  fallTimeMs: [100, 10000],
  minDurationMs: [0, 60000],
  maxDurationMs: [0, 60000],
  msPerSqrtPencil: [0, 10000],
  spawnDurationMs: [0, 60000],
  cursorRadius: [1, 200],
  friction: [0, 5],
  restitution: [0, 1],
  linearDamping: [0, 10],
  angularDamping: [0, 10],
  seed: [0, 4294967295, true],
};

// Merges settings over the defaults, clamps everything, throws on unusable input.
// autoWidth: the px width to use when boxWidth is 'auto'. Warnings are logged and kept in cfg.warnings.
export function validate(input, autoWidth = 500) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Settings must be a JSON object.');
  if (input.count == null || !Number.isFinite(Number(input.count))) throw new Error('Settings need a numeric "count".');
  const warnings = [];
  const warn = (msg) => {
    warnings.push(msg);
    console.warn(`[rewards-box] ${msg}`);
  };
  const cfg = { ...DEFAULTS, ...input };
  if (cfg.boxWidth === 'auto') cfg.boxWidth = autoWidth;

  for (const [key, [min, max, int]] of Object.entries(RANGES)) {
    if (cfg[key] == null) continue; // optional keys (spawnDurationMs, seed)
    let v = Number(cfg[key]);
    if (!Number.isFinite(v)) {
      warn(`${key} is not a number; using the default`);
      cfg[key] = DEFAULTS[key];
      continue;
    }
    if (int) v = Math.floor(v);
    const c = Math.min(max, Math.max(min, v));
    if (c !== v) warn(`${key} ${v} is outside ${min}–${max}; using ${c}`);
    cfg[key] = c;
  }
  if (cfg.maxDurationMs < cfg.minDurationMs) {
    warn(`maxDurationMs is below minDurationMs; using ${cfg.minDurationMs}`);
    cfg.maxDurationMs = cfg.minDurationMs;
  }
  cfg.interactive = Boolean(cfg.interactive);

  let images = Array.isArray(cfg.images) ? cfg.images.filter((u) => typeof u === 'string' && u) : [];
  if (!images.length) {
    warn('images is empty or invalid; using the default');
    images = [...DEFAULTS.images];
  }
  if (images.length > cfg.maxImages) {
    warn(`images has ${images.length} entries; using the first ${cfg.maxImages}`);
    images = images.slice(0, cfg.maxImages);
  }
  const sizes = Array.isArray(cfg.imageSizes) ? cfg.imageSizes : [];
  cfg.imageSizes = images.map((url, i) => {
    const w = Number(Array.isArray(sizes[i]) ? sizes[i][0] : sizes[i]); // an old [w, h] pair keeps its width
    if (sizes[i] == null || sizes[i] === '' || !Number.isFinite(w)) {
      warn(`no valid width for ${url}; using ${DEFAULTS.imageSizes[0]}`);
      return DEFAULTS.imageSizes[0];
    }
    const c = Math.min(cfg.maxSide, Math.max(cfg.minSide, w));
    if (c !== w) warn(`width ${w} for ${url} is outside ${cfg.minSide}–${cfg.maxSide}; using ${c}`);
    return c;
  });
  cfg.images = images;
  cfg.warnings = warnings;
  return cfg;
}
