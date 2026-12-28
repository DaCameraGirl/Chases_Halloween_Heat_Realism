// Character collision and navigation, independent of any visual mesh.
//
// moveCircle(): swept circle-vs-AABB movement. The move is split into sub-steps no
// longer than a fraction of the radius (no tunnelling), and after each sub-step the
// circle is pushed out of every overlapping box along the shortest separating
// direction. That gives wall sliding and clean corner handling, and a character that
// starts inside geometry is always ejected instead of locking up.
//
// NavGrid: walkable grid built from the same solids, A* with octile moves and
// line-of-sight smoothing. Used by No-Face, objective guidance and test bots.

export class SolidIndex {
  constructor(solids, cell = 4) {
    this.cell = cell; this.map = new Map(); this.dynamic = [];
    for (const s of solids) {
      if (s.minX === undefined) continue;
      if (s.car) { this.dynamic.push(s); continue; }   // moving boxes are checked every query
      for (let gx = Math.floor(s.minX / cell); gx <= Math.floor(s.maxX / cell); gx++)
        for (let gz = Math.floor(s.minZ / cell); gz <= Math.floor(s.maxZ / cell); gz++) {
          const k = gx * 4096 + gz; let a = this.map.get(k); if (!a) this.map.set(k, a = []); a.push(s);
        }
    }
  }
  query(x, z, r, out = []) {
    out.length = 0; const c = this.cell, seen = new Set();
    for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++)
      for (let gz = Math.floor((z - r) / c); gz <= Math.floor((z + r) / c); gz++) {
        const a = this.map.get(gx * 4096 + gz); if (!a) continue;
        for (const s of a) if (!seen.has(s)) { seen.add(s); out.push(s); }
      }
    for (const s of this.dynamic) out.push(s);
    return out;
  }
}

const tmp = [];
/** Push a circle out of all overlapping boxes. Returns true if any contact. */
function resolve(pos, r, index, ignore, bounds) {
  let hit = false;
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (const s of index.query(pos.x, pos.z, r + 0.5, tmp)) {
      if (s === ignore || (ignore && s.car && s.car === ignore.car)) continue;
      if (s.walkable || s.carOnly) continue; // carOnly: doorway barriers that stop vehicles, not people
      const cx = Math.max(s.minX, Math.min(pos.x, s.maxX));
      const cz = Math.max(s.minZ, Math.min(pos.z, s.maxZ));
      let dx = pos.x - cx, dz = pos.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = moved = true;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2), push = r - d + 1e-4;
        pos.x += (dx / d) * push; pos.z += (dz / d) * push;
      } else {
        // Centre inside the box: leave by the nearest face.
        const l = pos.x - s.minX, rr = s.maxX - pos.x, t = pos.z - s.minZ, b = s.maxZ - pos.z;
        const m = Math.min(l, rr, t, b);
        if (m === l) pos.x = s.minX - r; else if (m === rr) pos.x = s.maxX + r;
        else if (m === t) pos.z = s.minZ - r; else pos.z = s.maxZ + r;
      }
    }
    if (!moved) break;
  }
  if (bounds) { pos.x = Math.max(-bounds, Math.min(bounds, pos.x)); pos.z = Math.max(-bounds, Math.min(bounds, pos.z)); }
  return hit;
}

/**
 * Move a circle by (dx, dz) with sliding. pos is {x, z} and is updated in place.
 * Returns { x, z, hit } where x/z is the displacement actually achieved.
 */
export function moveCircle(pos, dx, dz, r, index, { ignore = null, bounds = 47.5 } = {}) {
  const x0 = pos.x, z0 = pos.z;
  const len = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(len / (r * 0.4)));
  let hit = resolve(pos, r, index, ignore, bounds);
  for (let i = 0; i < steps; i++) {
    pos.x += dx / steps; pos.z += dz / steps;
    if (resolve(pos, r, index, ignore, bounds)) hit = true;
  }
  return { x: pos.x - x0, z: pos.z - z0, hit };
}

/** Ray (2D) vs boxes, for camera collision. Returns the smallest t in [0,1] where the
 *  segment a->b enters a box taller than minHeight at that point, else 1. */
export function segmentHit(ax, ay, az, bx, by, bz, index, pad = 0.25) {
  let best = 1;
  const minX = Math.min(ax, bx), maxX = Math.max(ax, bx), minZ = Math.min(az, bz), maxZ = Math.max(az, bz);
  const cand = index.query((minX + maxX) / 2, (minZ + maxZ) / 2, Math.max(maxX - minX, maxZ - minZ) / 2 + 1, []);
  const dx = bx - ax, dz = bz - az, dy = by - ay;
  for (const s of cand) {
    if (s.noCamera || s.carOnly) continue;
    const x0 = s.minX - pad, x1 = s.maxX + pad, z0 = s.minZ - pad, z1 = s.maxZ + pad;
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[ax, dx, x0, x1], [az, dz, z0, z1]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
      let ta = (lo - p) / d, tb = (hi - p) / d; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) break;
    }
    if (t0 > t1 || t0 > 1) continue;
    const yAt = ay + dy * t0;
    if (yAt > (s.maxY ?? 9)) continue; // passes over low objects (rails, hedges, benches)
    if (t0 < best) best = t0;
  }
  return best;
}

// With { vehicle: true } the grid also contains doorway barriers and other cars, so a
// route is one a car really fits through. Pass the driven car as ignoreCar.
export class NavGrid {
  constructor(solids, { cell = 0.5, bounds = 47, agentRadius = 0.45, vehicle = false, ignoreCar = null } = {}) {
    this.cell = cell; this.min = -bounds; this.n = Math.round((bounds * 2) / cell) + 1;
    const n = this.n; this.blocked = new Uint8Array(n * n);
    for (const s of solids) {
      if (s.minX === undefined || s.walkable) continue;
      if (vehicle ? s.car && s.car === ignoreCar : s.car || s.carOnly) continue;
      const pad = agentRadius;
      for (let gx = Math.ceil((s.minX - pad - this.min) / cell); gx <= Math.floor((s.maxX + pad - this.min) / cell); gx++)
        for (let gz = Math.ceil((s.minZ - pad - this.min) / cell); gz <= Math.floor((s.maxZ + pad - this.min) / cell); gz++)
          if (gx >= 0 && gz >= 0 && gx < n && gz < n) this.blocked[gx * n + gz] = 1;
    }
    for (let i = 0; i < n; i++) for (const j of [0, n - 1]) { this.blocked[i * n + j] = 1; this.blocked[j * n + i] = 1; }
  }
  cellOf(x, z) { const n = this.n; return [Math.max(0, Math.min(n - 1, Math.round((x - this.min) / this.cell))), Math.max(0, Math.min(n - 1, Math.round((z - this.min) / this.cell)))]; }
  world(gx, gz) { return [this.min + gx * this.cell, this.min + gz * this.cell]; }
  free(gx, gz) { return gx >= 0 && gz >= 0 && gx < this.n && gz < this.n && !this.blocked[gx * this.n + gz]; }
  nearestFree(gx, gz) {
    if (this.free(gx, gz)) return [gx, gz];
    for (let r = 1; r < 12; r++) for (let dx = -r; dx <= r; dx++) for (const dz of [-r, r]) {
      if (this.free(gx + dx, gz + dz)) return [gx + dx, gz + dz];
      if (this.free(gx + dz, gz + dx)) return [gx + dz, gz + dx];
    }
    return [gx, gz];
  }
  lineFree(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.ceil(d / (this.cell * 0.5));
    for (let i = 1; i < steps; i++) { const [gx, gz] = this.cellOf(ax + (bx - ax) * i / steps, az + (bz - az) * i / steps); if (!this.free(gx, gz)) return false; }
    return true;
  }
  /** A* from world (sx,sz) to (tx,tz). Returns smoothed list of [x,z] waypoints (excluding start).
   *  With goalRadius > 0 the route ends at the first free cell within that distance of the
   *  target (parking beside an indoor objective) instead of at the target itself. */
  path(sx, sz, tx, tz, { maxNodes = 40000, goalRadius = 0 } = {}) {
    const n = this.n;
    const [s0, s1] = this.nearestFree(...this.cellOf(sx, sz));
    const [g0, g1] = this.nearestFree(...this.cellOf(tx, tz));
    const start = s0 * n + s1; let goal = g0 * n + g1;
    const near = c => { const [wx, wz] = this.world(Math.floor(c / n), c % n); return Math.hypot(wx - tx, wz - tz) <= goalRadius; };
    if (goalRadius && near(start)) return [this.world(s0, s1)];
    if (start === goal) return [[tx, tz]];
    const g = this.g || (this.g = new Float32Array(n * n)); g.fill(Infinity);
    const came = this.came || (this.came = new Int32Array(n * n)); came.fill(-1);
    const closed = this.closed || (this.closed = new Uint8Array(n * n)); closed.fill(0);
    const heap = [];
    const push = (f, c) => { heap.push([f, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const h = c => { const dx = Math.abs(Math.floor(c / n) - g0), dz = Math.abs(c % n - g1); return Math.max(0, Math.max(dx, dz) + 0.414 * Math.min(dx, dz) - goalRadius * 1.09 / this.cell); };
    g[start] = 0; push(h(start), start); let found = false, count = 0;
    while (heap.length && count++ < maxNodes) {
      const [, cur] = pop(); if (closed[cur]) continue; closed[cur] = 1;
      if (goalRadius ? near(cur) : cur === goal) { goal = cur; found = true; break; }
      const cx = Math.floor(cur / n), cz = cur % n;
      for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
        const nx = cx + dx, nz = cz + dz; if (!this.free(nx, nz)) continue;
        if (dx && dz && (!this.free(cx + dx, cz) || !this.free(cx, cz + dz))) continue;
        const ni = nx * n + nz, cost = g[cur] + (dx && dz ? 1.414 : 1);
        if (cost < g[ni]) { g[ni] = cost; came[ni] = cur; push(cost + h(ni), ni); }
      }
    }
    if (!found) return null;
    const raw = [];
    for (let c = goal; c !== -1 && c !== start; c = came[c]) raw.unshift(this.world(Math.floor(c / n), c % n));
    if (!goalRadius) raw[raw.length - 1] = [tx, tz];
    // String-pull: keep only waypoints needed for line of sight.
    const out = []; let ax = sx, az = sz, i = 0;
    while (i < raw.length) {
      let j = raw.length - 1;
      while (j > i && !this.lineFree(ax, az, raw[j][0], raw[j][1])) j--;
      out.push(raw[j]); [ax, az] = raw[j]; i = j + 1;
    }
    return out;
  }
}
