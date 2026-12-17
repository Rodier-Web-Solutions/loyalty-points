// Editable fields for every key in data/settings.json. The JSON stays the source of truth:
// the form starts from it, highlights edits, and read() returns the edited settings for the next run.
import { IMAGE_OPTIONS } from './config.js';

// key: [label, hint]. Keys not listed here still get a field, labelled with the key itself.
const LABELS = {
  count: ['Points', 'Objects to drop, 0–4,000'],
  boxWidth: ['Box width', 'px, or "auto" to fill the page'],
  boxHeight: ['Box height', 'px'],
  images: ['Images', 'Tick the images to drop and set each one’s width in px; height follows the image'],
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

// "assets/confetti.svg" → "Confetti"
const nameOf = (url) => {
  const base = url.split('/').pop().replace(/\.svg$/i, '').replace(/[-_]+/g, ' ');
  return base.charAt(0).toUpperCase() + base.slice(1);
};

// One checkbox + width box per image: every IMAGE_OPTIONS entry, plus any other URL the JSON lists.
// Stands in for both the images and imageSizes keys.
function imagePicker(json) {
  const chosen = Array.isArray(json.images) ? json.images : [];
  const widths = Array.isArray(json.imageSizes) ? json.imageSizes : [];
  const options = [...IMAGE_OPTIONS];
  for (const url of chosen) if (!options.some((o) => o.url === url)) options.push({ url, width: IMAGE_OPTIONS[0].width });

  const wrap = document.createElement('fieldset');
  wrap.className = 'field field-images';
  wrap.innerHTML = '<legend class="field-label"></legend><div class="image-options"></div><span class="field-hint"></span>';
  const [label, hint] = LABELS.images;
  wrap.querySelector('.field-label').textContent = label;
  wrap.querySelector('.field-hint').textContent = hint;

  const rows = options.map((o) => {
    const i = chosen.indexOf(o.url);
    const row = document.createElement('label');
    row.className = 'image-option';
    row.innerHTML = '<input type="checkbox"><img alt=""><span class="image-name"></span><input type="number" min="2" max="80" step="any"><span class="image-unit">px</span>';
    const [box, img, name, width] = row.querySelectorAll('input, img, .image-name');
    img.src = o.url;
    name.textContent = nameOf(o.url);
    name.title = o.url;
    box.name = `image-${o.url}`;
    width.name = `image-width-${o.url}`;
    width.setAttribute('aria-label', `${nameOf(o.url)} width in px`);
    wrap.querySelector('.image-options').append(row);
    const initial = { on: i >= 0, w: String(i >= 0 && widths[i] != null ? widths[i] : o.width) };
    return { url: o.url, box, width, row, initial };
  });

  const state = () => rows.map((r) => `${r.box.checked ? 1 : 0}:${r.width.value}`).join('|');
  const initial = rows.map((r) => `${r.initial.on ? 1 : 0}:${r.initial.w}`).join('|');
  const sync = () => {
    for (const r of rows) {
      r.row.classList.toggle('is-on', r.box.checked);
      r.width.disabled = !r.box.checked;
    }
  };
  wrap.addEventListener('input', sync);
  return {
    key: 'images',
    wrap,
    initial,
    current: state,
    set() {
      for (const r of rows) {
        r.box.checked = r.initial.on;
        r.width.value = r.initial.w;
      }
      sync();
    },
    // Ticked images in the JSON's order first, then newly ticked ones in list order.
    read(out) {
      const on = rows.filter((r) => r.box.checked);
      on.sort((a, b) => rank(a) - rank(b));
      out.images = on.map((r) => r.url);
      out.imageSizes = on.map((r) => Number(r.width.value));
    },
  };
  function rank(r) {
    const i = chosen.indexOf(r.url);
    return i >= 0 ? i : chosen.length + rows.indexOf(r);
  }
}

export function createSettingsForm(form, json, onChange) {
  const fields = [];
  for (const [key, value] of Object.entries(json)) {
    if (key === 'imageSizes' && 'images' in json) continue; // part of the image picker
    if (key === 'images') {
      const f = imagePicker(json);
      form.append(f.wrap);
      fields.push(f);
      continue;
    }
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
    fields.push({
      key, wrap, initial, current, set,
      read(out) {
        const v = kind === 'bool' ? current() : parse[kind](current());
        if (v !== undefined) out[key] = v;
      },
    });
  }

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
      for (const f of fields) f.read(out);
      return out;
    },
  };
}
