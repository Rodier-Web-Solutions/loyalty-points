// Rapier world: walls, spawning, fixed stepping, falling → landed tracking, settle checks.
// Everything outside this file works in pixels; Rapier works in meters (cfg.pxPerMeter px = 1 m).

// Collision group bits (Rapier packs membership << 16 | filter into one 32-bit number).
const WALL = 1, FALLING = 2, LANDED = 4, CURSOR = 8, LAYER0 = 16;
const groups = (member, filter) => ((member << 16) | filter) >>> 0;
// Solver groups: falling objects pass through each other (contacts still reported, no forces),
// so a dense spawn stream can't jam. Once landed they collide with everything in their layer.
const FALLING_SOLVER = groups(FALLING, WALL | LANDED | CURSOR);
const ALL = groups(0xffff, 0xffff);

export function createSim(R, cfg, types, rng) {
  const S = cfg.pxPerMeter;
  const W = cfg.boxWidth, H = cfg.boxHeight;
  const dt = 1 / cfg.stepHz;
  const spawnLine = H * cfg.spawnY;
  const fallS = cfg.fallTimeMs / 1000;
  const gravity = (2 * (H - spawnLine)) / (fallS * fallS); // g = 2h / t², px/s²
  const rand = (amp) => (rng() * 2 - 1) * amp;

  const world = new R.World({ x: 0, y: gravity / S }); // y points down, like the canvas
  world.timestep = dt;
  world.numSolverIterations = cfg.solverIterations;
  const events = new R.EventQueue(true);

  // Floor and two side walls (open top). Side walls rise wallOverhang px above the box.
  const T = cfg.wallThickness, top = -cfg.wallOverhang, wallH = H - top;
  const fixed = world.createRigidBody(R.RigidBodyDesc.fixed());
  const wall = (cx, cy, hw, hh) =>
    world.createCollider(
      R.ColliderDesc.cuboid(hw / S, hh / S)
        .setTranslation(cx / S, cy / S)
        .setFriction(cfg.friction)
        .setRestitution(cfg.restitution)
        .setCollisionGroups(groups(WALL, 0xffff)),
      fixed,
    ).handle;
  const walls = new Set([
    wall(W / 2, H + T / 2, W / 2 + T, T / 2),
    wall(-T / 2, top + wallH / 2, T / 2, wallH / 2),
    wall(W + T / 2, top + wallH / 2, T / 2, wallH / 2),
  ]);

  // Cursor: a kinematic ball that only touches FALLING objects.
  let cursor = null;
  if (cfg.interactive) {
    const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(-1000, -1000));
    const col = world.createCollider(
      R.ColliderDesc.ball(cfg.cursorRadius / S).setCollisionGroups(groups(CURSOR, FALLING)).setEnabled(false),
      body,
    );
    cursor = { body, col };
  }

  // Split the count across types; leftovers go one each to random types. Then round-robin the order.
  const n = types.length;
  const left = types.map(() => Math.floor(cfg.count / n));
  const pick = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pick[i], pick[j]] = [pick[j], pick[i]];
  }
  for (let i = 0; i < cfg.count % n; i++) left[pick[i]]++;
  const order = [];
  for (let k = 0; order.length < cfg.count; k = (k + 1) % n) if (left[k]-- > 0) order.push(k);

  // Pacing: total = clamp(msPerSqrtPencil · √count, min, max) unless spawnDurationMs is set.
  const durationMs =
    cfg.spawnDurationMs ??
    Math.min(cfg.maxDurationMs, Math.max(cfg.minDurationMs, cfg.msPerSqrtPencil * Math.sqrt(cfg.count)));
  const interval = cfg.count ? durationMs / 1000 / cfg.count : 0;

  const objs = []; // { body, col, type, layer, landed, alive, born }
  const byHandle = new Map(); // collider handle → obj
  const layers = Array.from({ length: cfg.depthLayers }, () => []); // draw lists, back to front
  let falling = []; // not yet landed
  let settling = []; // landed, not yet frozen
  let time = 0, steps = 0, nextSpawn = 0, lastSpawn = 0;
  let pileTop = Infinity; // smallest y (px) reached by a frozen object
  let firstLandMs = null;

  function spawn(type) {
    const t = types[type];
    const layer = Math.floor(rng() * cfg.depthLayers);
    const bit = LAYER0 << layer;
    const x = W / 2 + rand(cfg.spawnSpread);
    const y = Math.max(top + cfg.spawnClearance, Math.min(spawnLine, pileTop - cfg.spawnClearance));
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x / S, y / S)
        .setRotation(rng() * Math.PI * 2)
        .setLinvel(rand(cfg.spawnPush) / S, 0)
        .setAngvel(rand(cfg.spawnSpin))
        .setLinearDamping(cfg.linearDamping)
        .setAngularDamping(cfg.angularDamping)
        .setCcdEnabled(cfg.ccd),
    );
    const r = Math.min(t.w, t.h) * cfg.cornerRadius;
    const col = world.createCollider(
      R.ColliderDesc.roundCuboid((t.w / 2 - r) / S, (t.h / 2 - r) / S, r / S)
        .setFriction(cfg.friction)
        .setRestitution(cfg.restitution)
        .setCollisionGroups(groups(FALLING | bit, bit | WALL | CURSOR))
        .setSolverGroups(FALLING_SOLVER)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    const o = { body, col, type, layer, bit, landed: false, frozen: false, still: 0, alive: true, born: time };
    objs.push(o);
    layers[layer].push(o);
    falling.push(o);
    byHandle.set(col.handle, o);
  }

  function land(o) {
    if (o.landed) return;
    o.landed = true;
    o.col.setCollisionGroups(groups(LANDED | o.bit, o.bit | WALL));
    o.col.setSolverGroups(ALL);
    if (cfg.ccd) o.body.enableCcd(false); // only fast-falling bodies can tunnel
    settling.push(o);
    if (firstLandMs === null) firstLandMs = Math.round((time - o.born) * 1000);
  }

  // Only frozen (truly settled) objects count toward the pile top, so a mid-air bump
  // (cursor, wall, bounce) can never drag the spawn line down from the top.
  function freeze(o) {
    o.frozen = true;
    o.body.setBodyType(R.RigidBodyType.Fixed, false);
    const y = o.body.translation().y * S - types[o.type].reach;
    if (y < pileTop) pileTop = y;
  }

  function remove(o) {
    o.alive = false;
    byHandle.delete(o.col.handle);
    world.removeRigidBody(o.body);
  }

  function step() {
    while (objs.length < order.length && time >= nextSpawn) {
      spawn(order[objs.length]);
      lastSpawn = time;
      nextSpawn += interval * (1 + rand(cfg.spawnJitter));
    }
    world.step(events);
    time += dt;
    steps++;

    // A falling object lands for good when it touches a wall, the floor, or a landed object.
    events.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = byHandle.get(h1), b = byHandle.get(h2);
      if (a && !a.landed && (walls.has(h2) || b?.landed)) land(a);
      if (b && !b.landed && (walls.has(h1) || a?.landed)) land(b);
    });

    // Catch-all: anything that has stopped while still "falling" (e.g. resting on the cursor) lands.
    if (steps % 10 === 0) {
      falling = falling.filter((o) => o.alive && !o.landed);
      for (const o of falling) {
        if (time - o.born < 0.25) continue;
        const v = o.body.linvel();
        if (Math.hypot(v.x, v.y) * S < cfg.landedSpeed) land(o);
      }
      // Freeze landed objects that have stayed still, so a big pile doesn't keep its whole island awake.
      if (cfg.freezeAfterMs > 0) {
        settling = settling.filter((o) => o.alive && !o.frozen);
        for (const o of settling) {
          const v = o.body.linvel();
          const still = Math.hypot(v.x, v.y) * S < cfg.freezeSpeed && Math.abs(o.body.angvel()) < cfg.freezeSpin;
          o.still = still ? o.still + 10 * dt : 0;
          if (o.still * 1000 >= cfg.freezeAfterMs) freeze(o);
        }
      }
    }
    // Remove anything that escaped the box.
    if (steps % cfg.stepHz === 0) {
      for (const o of objs) {
        if (!o.alive) continue;
        const p = o.body.translation();
        if (p.y * S > H + T || p.x * S < -T || p.x * S > W + T) remove(o);
      }
    }
  }

  return {
    world,
    layers,
    pxPerMeter: S,
    get spawned() { return objs.length; },
    get time() { return time; },
    get firstLandMs() { return firstLandMs; },
    step,
    // Done once everything spawned and every body sleeps (or settleTimeoutMs passed since the last spawn).
    settled() {
      if (objs.length < order.length) return false;
      if (time - lastSpawn > cfg.settleTimeoutMs / 1000) return true;
      for (const o of objs) if (o.alive && !o.frozen && !o.body.isSleeping()) return false;
      return true;
    },
    awake() {
      let k = 0;
      for (const o of objs) if (o.alive && !o.frozen && !o.body.isSleeping()) k++;
      return k;
    },
    alive() {
      let k = 0;
      for (const o of objs) if (o.alive) k++;
      return k;
    },
    setCursor(x, y, active, teleport) {
      if (!cursor) return;
      cursor.col.setEnabled(active);
      const p = { x: x / S, y: y / S };
      if (teleport) cursor.body.setTranslation(p, true);
      cursor.body.setNextKinematicTranslation(p);
    },
    free() {
      events.free();
      world.free();
    },
  };
}
