// Editable fields for every key in data/settings.json. The JSON stays the source of truth:
// the form starts from it, highlights edits, and read() returns the edited settings for the next run.
import { IMAGE_OPTIONS } from './config.js';

// key: [label, hint]. Keys not listed here still get a field, labelled with the key itself.
const LABELS = {
  count: ['Points', 'Objects to drop, 0–4,000'],
  boxWidth: ['Box width', 'px, or "auto" to fill the page'],
  boxHeight: ['Box height', 'px'],
  images: ['Images', `SVG URLs, comma-separated. Available: ${IMAGE_OPTIONS.join(', ')}`],
  imageSizes: ['Image widths', 'px width per image, e.g. 10, 20; height follows each SVG'],
  depthLayers: ['Depth layers', '1–8 piles side by side'],
  spawnY: ['Drop height', '0 = top, 0.5 = halfway'],
  spawnSpread: ['Drop spread', 'px either side of center'],
  fallTimeMs: ['Fall time', 'ms to reach the floor'],
  minDurationMs: ['Shortest drop', 'ms'],
  maxDurationMs: ['Longest drop', 'ms'],
  msPerSqrtPencil: ['Pacing', 'ms × √count'],
  spawnDurationMs: ['Exact drop time', 'ms, overrides pacing'],
  interactive: ['Cursor bumps objects', 'Falling objects bounce off the pointer'],
  cursorRadius: ['Cursor size', 'px radius'],
  friction: ['Friction', 'Higher = steeper mound'],
  restitution: ['Bounce', '0–1'],
  linearDamping: ['Linear damping', '0–10'],
  angularDamping: ['Spin damping', '0–10'],
  seed: ['Seed', 'Same seed = same drop'],
};

const kindOf = (v) =>
  typeof v === 'boolean' ? 'bool'
  : typeof v === 'number' ? 'number'
  : Array.isArray(v) && v.length && v.every((n) => typeof n === 'number') ? 'numbers'
  : Array.isArray(v) ? 'list'
  : 'text';

const format = {
  number: (v) => String(v),
  numbers: (v) => v.join(', '),
  list: (v) => v.join(', '),
  text: (v) => (v == null ? '' : String(v)),
};

const split = (s) => s.split(',').map((p) => p.trim()).filter(Boolean);
const parse = {
  number: (s) => (s.trim() === '' ? undefined : Number(s)),
  numbers: (s) => split(s).map(Number),
  list: split,
  text: (s) => {
    const t = s.trim();
    return t === '' ? undefined : Number.isFinite(Number(t)) ? Number(t) : t;
  },
};

export function createSettingsForm(form, json, onChange) {
  const fields = Object.entries(json).map(([key, value]) => {
    const kind = kindOf(value);
    const [label, hint] = LABELS[key] ?? [key, ''];
    const wrap = document.createElement('label');
    wrap.className = `field field-${kind}`;
    const input = document.createElement('input');
    input.name = key;
    input.id = `setting-${key}`;
    if (kind === 'bool') {
      input.type = 'checkbox';
      wrap.innerHTML = `<span class="field-label"></span><span class="toggle"></span><span class="field-hint"></span>`;
      wrap.querySelector('.toggle').append(input, document.createElement('span'));
    } else {
      input.type = kind === 'number' ? 'number' : 'text';
      if (kind === 'number') input.step = 'any';
      input.autocomplete = 'off';
      input.spellcheck = false;
      wrap.innerHTML = `<span class="field-label"></span><span class="field-hint"></span>`;
      wrap.insertBefore(input, wrap.lastChild);
    }
    wrap.querySelector('.field-label').textContent = label;
    wrap.querySelector('.field-hint').textContent = hint;
    form.append(wrap);
    const initial = kind === 'bool' ? value : format[kind](value);
    const current = () => (kind === 'bool' ? input.checked : input.value);
    const set = (v) => (kind === 'bool' ? (input.checked = v) : (input.value = v));
    return { key, kind, wrap, initial, current, set };
  });

  const changes = () => fields.filter((f) => f.current() !== f.initial).length;
  const refresh = () => {
    for (const f of fields) f.wrap.classList.toggle('is-changed', f.current() !== f.initial);
    onChange?.(changes());
  };
  form.addEventListener('input', refresh);

  function reset() {
    for (const f of fields) f.set(f.initial);
    refresh();
  }
  reset();

  return {
    reset,
    changes,
    read() {
      const out = {};
      for (const f of fields) {
        const v = f.kind === 'bool' ? f.current() : parse[f.kind](f.current());
        if (v !== undefined) out[f.key] = v;
      }
      return out;
    },
  };
}
