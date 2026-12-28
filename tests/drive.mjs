// Real-time driving test (keyboard only after setup) on actual hardware (no teleporting).
// Drives an Edge/Chrome instance over CDP: New Game from the title screen,
// then for each objective steers the camera toward it, holds W (Shift to
// sprint when stamina allows), sidesteps when blocked, and presses E on
// arrival. Records a screencast and writes a JSON report.
// Usage: node tests/walkthrough.mjs <cdpPort> <outDir>
import { mkdir, writeFile } from "node:fs/promises";

const port = Number(process.argv[2] || 9333);
const outDir = process.argv[3] || "walkthrough-out";
const sleep = ms => new Promise(r => setTimeout(r, ms));
await mkdir(outDir + "/frames", { recursive: true });

let target;
for (let i = 0; i < 60 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/index\.html(?:\?|$)/.test(t.url)); } catch { /* retry */ }
  if (!target) await sleep(500);
}
if (!target) throw new Error("Local game page not found on the isolated CDP browser");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => (ws.onopen = r));
let id = 0; const pending = {}; const frames = [];
ws.onmessage = async e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending[msg.id]) { pending[msg.id](msg); delete pending[msg.id]; }
  if (msg.method === "Page.screencastFrame") {
    const { data, metadata, sessionId } = msg.params;
    const n = frames.length;
    frames.push(metadata.timestamp);
    writeFile(`${outDir}/frames/f${String(n).padStart(5, "0")}.jpg`, Buffer.from(data, "base64"));
    send("Page.screencastFrameAck", { sessionId });
  }
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const key = (type, code, keyName, vk) => send("Input.dispatchKeyEvent", { type, code, key: keyName, windowsVirtualKeyCode: vk });
const press = async (code, k, vk) => { await key("keyDown", code, k, vk); await sleep(90); await key("keyUp", code, k, vk); };

await send("Page.enable");
for (let i = 0; i < 120; i++) { if (await ev("!!(window.__hh && __hh.state.menu === 'title')")) break; await sleep(500); }
await send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
await sleep(1500);
await ev(`document.querySelector('#titleScreen [data-action="new"]').click()`);
await sleep(800);
const audioStart = await ev("(() => { const ok = __hh.startAudioCapture(); return ok ? Date.now()/1000 : null; })()");
const audioCapture = audioStart !== null;


// Grid A* over collision boxes (1 m cells, padded by Chase's radius).
let solids = [];
const CELL = 1, MIN = -48, N = 97;
const blocked = new Uint8Array(N * N);
function buildGrid(pad = 1.6) {
  blocked.fill(0);
  for (const [x0, x1, z0, z1] of solids) {
    for (let gx = Math.floor((x0 - pad - MIN) / CELL); gx <= Math.ceil((x1 + pad - MIN) / CELL); gx++)
      for (let gz = Math.floor((z0 - pad - MIN) / CELL); gz <= Math.ceil((z1 + pad - MIN) / CELL); gz++)
        if (gx >= 0 && gz >= 0 && gx < N && gz < N) blocked[gx * N + gz] = 1;
  }
}
const toCell = v => Math.max(0, Math.min(N - 1, Math.round((v - MIN) / CELL)));
function findPath(sx, sz, tx, tz, radius = 0) {
  const start = toCell(sx) * N + toCell(sz), goal = toCell(tx) * N + toCell(tz);
  const g = new Float32Array(N * N).fill(Infinity), came = new Int32Array(N * N).fill(-1);
  // Binary min-heap of [f, cell].
  const heap = [];
  const push = (f, c) => { heap.push([f, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let s = i; if (l < heap.length && heap[l][0] < heap[s][0]) s = l; if (r < heap.length && heap[r][0] < heap[s][0]) s = r; if (s === i) break; [heap[s], heap[i]] = [heap[i], heap[s]]; i = s; } } return top; };
  const closed = new Uint8Array(N * N);
  push(0, start); g[start] = 0;
  const open = { get length() { return heap.length; } };
  const h = i => Math.hypot(Math.floor(i / N) - Math.floor(goal / N), (i % N) - (goal % N));
  let reached = -1;
  while (open.length) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const wx = Math.floor(cur / N) * CELL + MIN, wz = (cur % N) * CELL + MIN;
    if (!blocked[cur] && Math.hypot(wx - tx, wz - tz) <= radius) { reached = cur; break; }
    const cx = Math.floor(cur / N), cz = cur % N;
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const ni = nx * N + nz;
      if (blocked[ni]) continue;
      if (dx && dz && (blocked[(cx + dx) * N + cz] || blocked[cx * N + cz + dz])) continue;
      const cost = g[cur] + (dx && dz ? 1.414 : 1);
      if (cost < g[ni]) { g[ni] = cost; came[ni] = cur; push(cost + h(ni), ni); }
    }
  }
  const pts = [];
  if (reached < 0) return null;
  for (let c = reached; c !== start; c = came[c]) pts.unshift([Math.floor(c / N) * CELL + MIN, (c % N) * CELL + MIN]);
  return pts;
}

// Walk to a parked car using keyboard input. The planner reads the QA harness,
// but never teleports Chase, changes the timer, or disables the pursuer.
const startPos = await ev("__hh.chasePos()");
const cars = await ev("__hh.cars()");
const car = cars.filter(c => c.type !== "traffic").sort((a, b) => Math.hypot(a.x-startPos[0], a.z-startPos[2]) - Math.hypot(b.x-startPos[0], b.z-startPos[2]))[0];
let approached = false;
if (car) {
  const start = Date.now(); let path = null, pi = 0, planned = 0, moving = false;
  while (Date.now() - start < 30000) {
    const p = await ev("__hh.chasePos()");
    if (await ev("__hh.state.missionFailed")) break;
    if (Math.hypot(car.x-p[0], car.z-p[2]) < 2.9) { approached = true; break; }
    if (!path || Date.now()-planned > 2000) {
      solids = await ev("__hh.solids()"); buildGrid(0.45);
      path = findPath(p[0], p[2], car.x, car.z, 2.5); pi = 0; planned = Date.now();
    }
    if (!path?.length) break;
    while (pi < path.length-1 && Math.hypot(path[pi][0]-p[0], path[pi][1]-p[2]) < 1.3) pi++;
    const aim = path[pi];
    await ev(`__hh.setYaw(${Math.atan2(-(aim[0]-p[0]), -(aim[1]-p[2]))})`);
    if (!moving) { await key("keyDown", "KeyW", "w", 87); moving = true; }
    await sleep(60);
  }
  if (moving) await key("keyUp", "KeyW", "w", 87);
}
if (approached) { await sleep(300); await press("KeyF", "f", 70); await sleep(700); }
const report = { startedAt: new Date().toISOString(), approached, entered: !!(await ev("__hh.state.driving")), legs: [], ok: false };
if (!report.entered) report.failed = "Could not walk to and enter a parked car";
const t0 = Date.now();
const down = {};
const set = async (code, k, vk, on) => { if (!!down[code] !== on) { await key(on ? "keyDown" : "keyUp", code, k, vk); down[code] = on; } };
const W = on => set("KeyW", "w", 87, on), S = on => set("KeyS", "s", 83, on), A = on => set("KeyA", "a", 65, on), D = on => set("KeyD", "d", 68, on);
// Learn the steering sign: tap A while rolling.
if (report.entered) { await W(true); await sleep(1200); }
const a0 = (await ev("__hh.drive()"))?.angle ?? 0; if (report.entered) { await A(true); await sleep(500); await A(false); }
const a1 = (await ev("__hh.drive()"))?.angle ?? a0; const aSign = Math.sign(a1 - a0) || 1; report.steerSign = aSign;
const targets = await ev("__hh.zoneTargets()");
let maxSpeed = 0, reverses = 0;
for (const tg of (process.env.DRIVE_DEBUG ? targets.slice(0, 1) : targets)) {
  if (report.failed) break;
  const leg = { type: tg.type, arrived: false, seconds: 0, reverses: 0, obstructions: [] };
  const ls = Date.now();
  let path = null, pi = 0, lastProg = Date.now(), lastPos = null;
  while (Date.now() - ls < 40000) {
    if (await ev("__hh.state.missionFailed")) { report.failed = "Chase was caught while driving"; break; }
    const d = await ev("__hh.drive()"); if (!d) break;
    maxSpeed = Math.max(maxSpeed, Math.abs(d.speed));
    // Shop objectives are indoors: by car, parking at the storefront entrance counts; Chase walks in.
    const INDOOR = new Set(["safehouse", "candyForge", "costume", "garage", "ward", "mutation"]);
    if (Math.hypot(tg.x - d.x, tg.z - d.z) < (INDOOR.has(tg.type) ? 9 : Math.max(5, tg.r + 3))) { leg.arrived = true; break; }
    // Replan every 2.5 s: traffic moves and blocks the old route.
    if (!path || Date.now() - (leg._plannedAt || 0) > 2500) {
      solids = await ev("__hh.solids(true)"); buildGrid();
      // A reachable parking point within the arrival area is an alternative to
      // the often obstructed objective centre, not a direct path through it.
      const arrivalRadius = INDOOR.has(tg.type) ? 8 : Math.max(4, tg.r + 2);
      path = findPath(d.x, d.z, tg.x, tg.z, arrivalRadius); pi = 0; leg._plannedAt = Date.now();
      if (!path || !path.length) {
        leg.obstructions.push({ x: d.x, z: d.z, target: [tg.x, tg.z], reason: "No reachable parking route in current collision grid" });
        await W(false); await A(false); await D(false); await S(false);
        console.log("OBSTRUCTION " + JSON.stringify(leg.obstructions.at(-1)));
        // Refresh dynamic obstacles before trying another route.
        await sleep(1000); continue;
      }
    }
    while (pi < path.length - 1 && Math.hypot(path[pi][0] - d.x, path[pi][1] - d.z) < 3) pi++;
    const look = path[Math.min(pi + 2, path.length - 1)];
    const want = Math.atan2(look[0] - d.x, look[1] - d.z);
    let err = Math.atan2(Math.sin(want - d.angle), Math.cos(want - d.angle));
    const turnLeft = err * aSign > 0;
    await A(Math.abs(err) > 0.08 && turnLeft); await D(Math.abs(err) > 0.08 && !turnLeft);
    const slow = Math.abs(err) > 0.7 && Math.abs(d.speed) > 4;
    await W(!slow); await S(slow);
    if (!lastPos || Math.hypot(d.x - lastPos[0], d.z - lastPos[1]) > 1.5) { lastPos = [d.x, d.z]; lastProg = Date.now(); }
    if (Date.now() - lastProg > 2000) { // stuck: reverse with opposite lock, then replan
      leg.reverses++; reverses++;
      await W(false); await A(turnLeft ? false : true); await D(turnLeft ? true : false); await S(true); await sleep(2000);
      await S(false); await A(false); await D(false); path = null; lastProg = Date.now();
    }
    if (process.env.DRIVE_DEBUG && (Date.now() - (globalThis._dbg || 0)) > 1000) { globalThis._dbg = Date.now(); console.log("DBG", d.x.toFixed(1), d.z.toFixed(1), "ang", d.angle.toFixed(2), "want", want.toFixed(2), "err", err.toFixed(2), "v", d.speed.toFixed(1), "pi", pi, "/", path?.length, "look", look); }
    await sleep(60);
  }
  leg.seconds = +((Date.now() - ls) / 1000).toFixed(1);
  delete leg._plannedAt; report.legs.push(leg);
  const p = await ev("__hh.drive()"); console.log("LEG " + JSON.stringify({ ...leg, at: p && [+p.x.toFixed(1), +p.z.toFixed(1)], target: [tg.x, tg.z] }));
  await A(false); await D(false); await W(false); await S(true); await sleep(900); await S(false);
  if (!leg.arrived) { report.failed ||= `Could not reach ${tg.type}`; break; }
}
report.maxSpeed = +maxSpeed.toFixed(1); report.reverses = reverses;
if (await ev("__hh.state.driving")) { await press("KeyF", "f", 70); await sleep(600); }
const ex = await ev("__hh.chasePos()");
report.exited = !(await ev("__hh.state.driving")); report.exitClear = !(await ev(`__hh.blockedAt(${ex[0]}, ${ex[2]})`));
report.ok = !report.failed && report.approached && report.entered && report.legs.length === targets.length && report.legs.every(l => l.arrived) && report.exited && report.exitClear;
report.totalSeconds = +((Date.now() - t0) / 1000).toFixed(1);
await sleep(1500);
await send("Page.stopScreencast");
report.audioCapture = audioCapture;
report.audioStartEpoch = audioStart;
const audioB64 = audioCapture ? await ev("__hh.stopAudioCapture()") : null;
if (audioB64) await writeFile(`${outDir}/audio.webm`, Buffer.from(audioB64, "base64"));
const span = (frames.at(-1) - frames[0]) || 1;
report.recording = { frames: frames.length, seconds: +span.toFixed(1), avgFps: +(frames.length / span).toFixed(1) };
await writeFile(`${outDir}/frames/timestamps.json`, JSON.stringify(frames));
await writeFile(`${outDir}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
process.exit(report.ok ? 0 : 1);
