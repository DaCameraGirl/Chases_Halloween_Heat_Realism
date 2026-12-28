// Real-time navigated walkthrough on actual hardware (no teleporting).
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
function buildGrid() {
  blocked.fill(0);
  // Cell centres inside (box + Chase's radius) are blocked. Rounding to the nearest centre
  // instead of outward keeps 3 m doorways open on a 1 m grid.
  const pad = 0.6;
  for (const [x0, x1, z0, z1] of solids) {
    for (let gx = Math.round((x0 - pad - MIN) / CELL); gx <= Math.round((x1 + pad - MIN) / CELL); gx++)
      for (let gz = Math.round((z0 - pad - MIN) / CELL); gz <= Math.round((z1 + pad - MIN) / CELL); gz++)
        if (gx >= 0 && gz >= 0 && gx < N && gz < N) blocked[gx * N + gz] = 1;
  }
}
const toCell = v => Math.max(0, Math.min(N - 1, Math.round((v - MIN) / CELL)));
function findPath(sx, sz, tx, tz) {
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
  while (open.length) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) break;
    const cx = Math.floor(cur / N), cz = cur % N;
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const ni = nx * N + nz;
      if (blocked[ni] && ni !== goal) continue;
      if (dx && dz && (blocked[(cx + dx) * N + cz] || blocked[cx * N + cz + dz])) continue;
      const cost = g[cur] + (dx && dz ? 1.414 : 1);
      if (cost < g[ni]) { g[ni] = cost; came[ni] = cur; push(cost + h(ni), ni); }
    }
  }
  const pts = [];
  for (let c = goal; c !== -1 && c !== start; c = came[c]) pts.unshift([Math.floor(c / N) * CELL + MIN, (c % N) * CELL + MIN]);
  return pts.length ? pts : [[tx, tz]];
}

solids = await ev("__hh.solids()");
buildGrid();
const report = { startedAt: new Date().toISOString(), legs: [], ok: false };
const t0 = Date.now();
let wDown = false, shiftDown = false;
const hold = async (down) => { if (down !== wDown) { await key(down ? "keyDown" : "keyUp", "KeyW", "w", 87); wDown = down; } };
const sprint = async (down) => { if (down !== shiftDown) { await key(down ? "keyDown" : "keyUp", "ShiftLeft", "Shift", 16); shiftDown = down; } };

for (let leg = 0; leg < 5; leg++) {
  const tgt = await ev("__hh.target()");
  if (!tgt) break;
  const legStart = Date.now();
  let distTravelled = 0, last = await ev("__hh.chasePos()"), stuckSince = Date.now(), sidestep = 0, arrived = false;
  let path = findPath(last[0], last[2], tgt.x, tgt.z), wp = 0, replans = 0;
  while (Date.now() - legStart < 90000) {
    const [x, , z] = await ev("__hh.chasePos()");
    const s = await ev("({m:__hh.state.mission, f:__hh.state.missionFailed, st:__hh.state.stamina, menu:__hh.state.menu})");
    if (s.f) { report.failed = "mission failed during leg " + tgt.type; break; }
    if (s.menu) await ev(`document.querySelector('#pauseScreen [data-action="resume"]')?.click()`);
    const dx = tgt.x - x, dz = tgt.z - z, dist = Math.hypot(dx, dz);
    distTravelled += Math.hypot(x - last[0], z - last[2]); last = [x, 0, z];
    if (dist < tgt.r + 0.6) { arrived = true; break; }
    // Defend like a player: throw a candy bomb when No-Face closes in.
    const nf = await ev("__hh.noFacePos()");
    if (nf && Math.hypot(nf[0] - x, nf[1] - z) < 7 && Date.now() - (report._lastBomb || 0) > 1500) {
      await ev(`__hh.setYaw(${Math.atan2(-(nf[0] - x), -(nf[1] - z))})`); await sleep(350);
      await press("KeyG", "g", 71); report._lastBomb = Date.now(); report.bombs = (report.bombs || 0) + 1;
      report.stuns = await ev("__hh.state.hits");
    }
    // Steer: camera forward = (-sin yaw, -cos yaw)
    while (wp < path.length - 1 && Math.hypot(path[wp][0] - x, path[wp][1] - z) < 1.3) wp++;
    const aim = dist < 3 ? [tgt.x, tgt.z] : path[Math.min(wp, path.length - 1)];
    let yaw = Math.atan2(-(aim[0] - x), -(aim[1] - z));
    if (sidestep > 0) { yaw += sidestep % 2 ? 1.2 : -1.2; sidestep--; }
    await ev(`__hh.setYaw(${yaw})`);
    await hold(true);
    await sprint(s.st > 35 && dist > 6);
    if (Math.hypot(x - (report._px ?? x), z - (report._pz ?? z)) > 0.25) { stuckSince = Date.now(); report._px = x; report._pz = z; }
    else if (Date.now() - stuckSince > 900) { sidestep = 8; path = findPath(x, z, tgt.x, tgt.z); wp = 0; replans++; stuckSince = Date.now(); report._px = x; report._pz = z; }
    await sleep(60);
  }
  await hold(false); await sprint(false);
  await sleep(250);
  await press("KeyE", "e", 69);
  await sleep(600);
  const after = await ev("({m:__hh.state.mission, c:__hh.state.missionComplete, h:Math.round(__hh.state.health), f:Math.round(__hh.state.fear), t:Math.round(__hh.state.timeLeft)})");
  report.legs.push({ objective: tgt.type, arrived, replans: typeof replans === "number" ? replans : 0, seconds: +((Date.now() - legStart) / 1000).toFixed(1), metresWalked: +distTravelled.toFixed(1), after });
  if (!arrived || report.failed) break;
}
report.ok = !!(await ev("__hh.state.missionComplete"));
report.totalSeconds = +((Date.now() - t0) / 1000).toFixed(1);
await sleep(2500);
await send("Page.stopScreencast");
report.audioCapture = audioCapture;
report.audioStartEpoch = audioStart;
const audioB64 = audioCapture ? await ev("__hh.stopAudioCapture()") : null;
if (audioB64) { await writeFile(`${outDir}/audio.webm`, Buffer.from(audioB64, "base64")); report.audioBytes = Math.round(audioB64.length * 0.75); }
await sleep(300);
const span = (frames.at(-1) - frames[0]) || 1;
report.recording = { frames: frames.length, seconds: +span.toFixed(1), avgFps: +(frames.length / span).toFixed(1) };
delete report._px; delete report._pz; delete report._lastBomb;
await writeFile(`${outDir}/frames/timestamps.json`, JSON.stringify(frames));
await writeFile(`${outDir}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
process.exit(report.ok ? 0 : 1);
