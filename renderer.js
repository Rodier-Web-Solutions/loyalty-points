// Canvas setup and per-frame drawing, back depth layer first.
// Frozen objects never move again, so each is baked once into its layer's cache canvas;
// a frame is then one drawImage per layer plus one setTransform + drawImage per moving object.

export function createRenderer(canvas, cfg, types, debug) {
  const dpr = window.devicePixelRatio || 1;
  const W = cfg.boxWidth, H = cfg.boxHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const ctx = canvas.getContext('2d');
  const caches = Array.from({ length: cfg.depthLayers }, () => {
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    return c.getContext('2d');
  });

  function drawObject(g, o, S) {
    const t = types[o.type];
    const p = o.body.translation();
    const x = p.x * S, y = p.y * S;
    if (y < -t.reach) return; // still above the box
    const a = o.body.rotation();
    const c = Math.cos(a) * dpr, s = Math.sin(a) * dpr;
    g.setTransform(c, s, -s, c, x * dpr, y * dpr);
    g.drawImage(t.sprite, -t.w / 2, -t.h / 2, t.w, t.h);
    if (debug) {
      g.fillStyle = o.landed ? 'rgba(0,150,0,0.35)' : 'rgba(230,0,0,0.6)';
      g.fillRect(-t.w / 2, -t.h / 2, t.w, t.h);
    }
  }

  return function draw(sim, pointer) {
    const S = sim.pxPerMeter;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    sim.layers.forEach((layer, i) => {
      for (const o of layer) {
        if (o.frozen && o.alive && !o.baked) {
          drawObject(caches[i], o, S);
          o.baked = true;
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(caches[i].canvas, 0, 0);
      for (const o of layer) if (o.alive && !o.baked) drawObject(ctx, o, S);
    });
    if (debug && pointer.active && cfg.interactive) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, cfg.cursorRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
}
