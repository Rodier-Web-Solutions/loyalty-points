// Loads each SVG once and rasterizes it to an offscreen canvas at its display size × devicePixelRatio.
// Each size is a width in px; the height follows the SVG's own aspect ratio.

// Returns [{ url, w, h, reach, sprite }] for every image that loaded; failed ones are dropped with a warning.
export async function loadSprites(urls, sizes, dpr, fallback) {
  const results = await Promise.all(
    urls.map((url, i) =>
      rasterize(url, sizes[i], dpr).catch((err) => {
        console.warn(`[loyalty-box] could not load ${url}; dropping it (${err.message})`);
        return null;
      }),
    ),
  );
  const types = results.filter(Boolean);
  if (!types.length) {
    console.warn('[loyalty-box] no images loaded; using the default');
    types.push(await rasterize(fallback.url, fallback.size, dpr));
  }
  return types;
}

async function rasterize(url, w, dpr) {
  const img = await loadImage(url);
  const h = img.naturalWidth && img.naturalHeight ? (w * img.naturalHeight) / img.naturalWidth : w;
  const sprite = document.createElement('canvas');
  sprite.width = Math.max(1, Math.round(w * dpr));
  sprite.height = Math.max(1, Math.round(h * dpr));
  sprite.getContext('2d').drawImage(img, 0, 0, sprite.width, sprite.height);
  return { url, w, h, reach: Math.hypot(w, h) / 2, sprite };
}

async function loadImage(url) {
  let res = null;
  try {
    res = await fetch(url);
  } catch {
    // Blocked by CORS: let the <img> load it directly (drawing doesn't need CORS).
  }
  if (res && !res.ok) throw new Error(`HTTP ${res.status}`);
  const src = res ? URL.createObjectURL(new Blob([withSize(await res.text())], { type: 'image/svg+xml' })) : url;
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } finally {
    if (res) URL.revokeObjectURL(src);
  }
  return img;
}

// Some browsers decode an SVG with no width/height at 0 × 0, so copy them from the viewBox.
function withSize(text) {
  const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (svg.nodeName !== 'svg') throw new Error('not an SVG');
  if (!svg.getAttribute('width') || !svg.getAttribute('height')) {
    const [, , vw = 100, vh = 100] = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    svg.setAttribute('width', vw);
    svg.setAttribute('height', vh);
  }
  return new XMLSerializer().serializeToString(svg);
}
