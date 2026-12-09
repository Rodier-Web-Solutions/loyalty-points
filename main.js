// Loads settings, wires physics + renderer, runs the fixed-step loop. Exposes window.loyaltyBox.
import { DEFAULTS, validate } from './config.js';
import { loadSprites } from './sprites.js';
import { createSim } from './physics.js';
import { createRenderer } from './renderer.js';

const RAPIER_URL = 'https://cdn.jsdelivr.net/npm/@dimforge/rapier2d-compat@0.21.0/dist/rapier.mjs';

const box = document.getElementById('box');
const canvas = document.getElementById('canvas');
const errorEl = document.getElementById('error');
const label = document.getElementById('count');
const debugEl = document.getElementById('debug');
const debug = new URLSearchParams(location.search).has('debug');
debugEl.hidden = !debug;

let R = null; // Rapier, loaded once
let run = null; // { cfg, types, sim, raf }
let loadId = 0;
const pointer = { x: 0, y: 0, active: false };

const randomSeed = () => Math.floor(Math.random() * 2 ** 32);
const plural = (k) => `${k} ${k === 1 ? 'object' : 'objects'}`;

// mulberry32: tiny seeded RNG so the same seed replays the same drop.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function showError(msg) {
  stop();
  errorEl.textContent = msg;
  errorEl.hidden = false;
  label.textContent = '';
}

async function getRapier() {
  if (!R) {
    const mod = await import(RAPIER_URL);
    await mod.default.init();
    R = mod.default;
  }
  return R;
}

async function load(settings) {
  const id = ++loadId;
  stop();
  try {
    const cfg = validate(settings);
    if (cfg.seed == null) cfg.seed = randomSeed();
    box.style.width = `${cfg.boxWidth}px`;
    box.style.height = `${cfg.boxHeight}px`;
    const fallback = { url: DEFAULTS.images[0], size: DEFAULTS.imageSizes[0] };
    let types;
    try {
      [, types] = await Promise.all([getRapier(), loadSprites(cfg.images, cfg.imageSizes, window.devicePixelRatio || 1, fallback)]);
    } catch (err) {
      throw new Error(R ? `Could not load images: ${err.message}` : `Physics engine failed to load: ${err.message}`);
    }
    if (id !== loadId) return; // a newer load() started meanwhile

    const area = types.reduce((sum, t) => sum + t.w * t.h, 0) / types.length;
    const capacity = Math.floor((cfg.packingFactor * cfg.boxWidth * cfg.boxHeight * cfg.depthLayers) / area);
    if (cfg.count > capacity) console.warn(`[loyalty-box] count ${cfg.count} exceeds the estimated box capacity of ${capacity}`);
    console.info(`[loyalty-box] seed ${cfg.seed}`);

    run = { cfg, types };
    start();
  } catch (err) {
    if (id === loadId) showError(err.message);
  }
}

function stop() {
  if (!run) return;
  cancelAnimationFrame(run.raf);
  run.sim?.free();
  run.sim = null;
}

function start() {
  stop();
  errorEl.hidden = true;
  const { cfg, types } = run;
  const sim = createSim(R, cfg, types, seeded(cfg.seed));
  const draw = createRenderer(canvas, cfg, types, debug);
  run.sim = sim;
  if (pointer.active) sim.setCursor(pointer.x, pointer.y, true, true);

  const stepMs = 1000 / cfg.stepHz;
  let acc = 0, last = performance.now(), fps = 60;

  function frame(now) {
    const dtMs = Math.min(Math.max(0, now - last), cfg.maxFrameMs);
    last = now;
    acc += dtMs;
    for (let k = 0; acc >= stepMs && k < cfg.maxSubsteps; k++, acc -= stepMs) sim.step();
    acc = Math.min(acc, stepMs); // drop time we couldn't catch up on

    draw(sim, pointer);
    const done = sim.settled();
    label.textContent = done ? plural(sim.alive()) : `${sim.spawned} / ${plural(cfg.count)}`;
    if (debug) {
      if (dtMs) fps += (1000 / dtMs - fps) * 0.1;
      debugEl.textContent =
        `fps ${fps.toFixed(0)}  bodies ${sim.alive()}  awake ${sim.awake()}\n` +
        `t ${sim.time.toFixed(2)}s  first land ${sim.firstLandMs ?? '–'}ms  seed ${cfg.seed}${done ? '  (stopped)' : ''}`;
    }
    run.raf = done ? 0 : requestAnimationFrame(frame);
  }

  if (cfg.count === 0) {
    draw(sim, pointer);
    label.textContent = plural(0);
    return;
  }
  run.raf = requestAnimationFrame(frame);
}

function replay(newSeed) {
  if (!run) return;
  if (newSeed) run.cfg.seed = randomSeed();
  start();
}

// Pointer → cursor bumper (Pointer Events, so touch works too).
function trackPointer(e, active, teleport) {
  const r = canvas.getBoundingClientRect();
  const w = run?.cfg.boxWidth ?? r.width, h = run?.cfg.boxHeight ?? r.height;
  pointer.x = ((e.clientX - r.left) * w) / r.width;
  pointer.y = ((e.clientY - r.top) * h) / r.height;
  pointer.active = active;
  run?.sim?.setCursor(pointer.x, pointer.y, active, teleport);
}
canvas.addEventListener('pointerenter', (e) => trackPointer(e, true, true));
canvas.addEventListener('pointermove', (e) => trackPointer(e, true, false));
canvas.addEventListener('pointerleave', (e) => trackPointer(e, false, false));
canvas.addEventListener('pointercancel', (e) => trackPointer(e, false, false));

document.getElementById('replay').addEventListener('click', (e) => replay(e.shiftKey));

window.loyaltyBox = { load, replay };

fetch('data/settings.json')
  .then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  })
  .then(load, (err) => showError(`Could not read data/settings.json: ${err.message}`));
