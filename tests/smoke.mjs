// Browser smoke/regression test. Serves the repo, loads the game with the
// dev-only QA harness, and checks boot, model load, controls, route
// progression, failure and restart. Run: node tests/smoke.mjs
// SMOKE_PART=controller or SMOKE_PART=core runs one half, so the two can run at once.
import { chromium } from "playwright";
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary" };
const server = http.createServer(async (req, res) => {
  let u = decodeURIComponent(req.url.split("?")[0]);
  if (u.endsWith("/")) u += "index.html";
  try {
    const data = await readFile(path.join(root, u));
    res.writeHead(200, { "Content-Type": types[path.extname(u)] || "application/octet-stream" });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;

const part = process.env.SMOKE_PART || "all";
if (!["all", "controller", "core"].includes(part)) throw new Error("Unknown SMOKE_PART " + part);
const failures = [];
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failures.push(msg); };

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// A synthetic standard pad exercises the browser input path, not physical hardware.
await page.addInitScript(() => {
  window.__testPad = null;
  window.__padReads = 0;
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => { window.__padReads++; return [window.__testPad]; } });
});
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(m.text()); });

await page.goto(`http://localhost:${port}/index.html?dev&quality=low`);
try { await page.waitForFunction(() => window.__hh, null, { timeout: 60000 }); }
catch (e) { console.log("BOOT FAILED. Page errors:\n" + errors.join("\n")); await browser.close(); server.close(); process.exit(1); }
await page.waitForTimeout(1500);

check(await page.$eval("#modelState", e => e.textContent) === "Chase", "Chase GLB loads (not fallback rig)");

// Title screen
const visible = sel => page.$eval(sel, el => !el.classList.contains("hidden") && getComputedStyle(el).display !== "none").catch(() => false);
check(await visible("#titleScreen"), "title screen shown on boot");
check(await page.$eval("#btnContinue", b => b.disabled), "Continue disabled with no save");
check(await page.evaluate(() => __hh.state.menu === "title"), "simulation paused on title");
if (part !== "core") {
await page.evaluate(() => { window.__testPad = { index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; });
await page.focus('#titleScreen [data-action="new"]');
await page.waitForTimeout(1000);
const padButton = async i => {
  let reads = await page.evaluate(n => { __testPad.buttons[n] = { pressed: true, value: 1 }; return __padReads; }, i);
  await page.waitForFunction(n => __padReads > n, reads, { timeout: 30000 });
  reads = await page.evaluate(n => { __testPad.buttons[n] = { pressed: false, value: 0 }; return __padReads; }, i);
  await page.waitForFunction(n => __padReads > n, reads, { timeout: 30000 });
};
await padButton(13);
check(await page.evaluate(() => document.activeElement?.dataset.action === "settings"), "simulated controller navigates past disabled Continue");
await padButton(0);
check(await visible("#settingsScreen"), "simulated controller opens Settings");
await padButton(1);
check(await visible("#titleScreen"), "simulated controller returns to title");
await padButton(0);
check(await page.evaluate(() => __hh.state.menu === null), "simulated controller starts a game");
await page.evaluate(() => { __hh.placeAt("costume"); __testPad.axes[0] = 0.05; });
await page.waitForTimeout(500);
const padStill = await page.evaluate(() => __hh.chasePos());
await page.waitForTimeout(500);
const padStillAfter = await page.evaluate(() => __hh.chasePos());
check(Math.hypot(padStill[0] - padStillAfter[0], padStill[2] - padStillAfter[2]) < 0.1, "controller dead zone prevents drift");
await padButton(2);
check(await page.evaluate(() => __hh.current()) === "garage", "simulated controller interacts with an objective");
await page.evaluate(() => { __testPad.axes[0] = 0; __hh.placeNearCar(); });
await padButton(4);
check(await page.evaluate(() => __hh.state.driving), "simulated controller enters a vehicle");
await page.evaluate(() => { __testPad.buttons[7] = { pressed: true, value: 1 }; });
await page.waitForFunction(() => (__hh.drive()?.speed || 0) > 1, null, { timeout: 20000 }).catch(() => {});
const triggerSpeed = await page.evaluate(() => __hh.drive()?.speed || 0);
check(triggerSpeed > 1, "simulated right trigger accelerates the vehicle");
await page.evaluate(() => { __testPad.buttons[7] = { pressed: false, value: 0 }; __testPad.buttons[6] = { pressed: true, value: 1 }; });
await page.waitForFunction(v => (__hh.drive()?.speed ?? v) < v - 0.3, triggerSpeed, { timeout: 20000 }).catch(() => {});
check(await page.evaluate(v => (__hh.drive()?.speed ?? v) < v - 0.3, triggerSpeed), "simulated left trigger brakes the vehicle");
await page.evaluate(() => { __testPad.buttons[6] = { pressed: false, value: 0 }; if (__hh.state.activeCar) __hh.state.activeCar.speed = 0; });
await padButton(4);
check(await page.evaluate(() => !__hh.state.driving), "simulated controller exits a vehicle");
await page.evaluate(() => { __testPad.axes[0] = 0; __testPad.axes[1] = -1; __testPad.buttons[5] = { pressed: true, value: 1 }; });
await page.waitForTimeout(500);
await page.evaluate(() => { window.__testPad = null; });
await page.waitForTimeout(800);
check(await page.evaluate(() => __hh.state.menu === "pause"), "disconnect during gameplay pauses the game");
}
if (part !== "controller") {
await page.reload();
await page.waitForFunction(() => window.__hh && __hh.state.menu === "title", null, { timeout: 60000 });
for (const [action, screen] of [["settings", "#settingsScreen"], ["controls", "#controlsScreen"], ["credits", "#creditsScreen"]]) {
  await page.click(`#titleScreen [data-action="${action}"]`);
  check(await visible(screen), `title > ${action} opens`);
  await page.click(`${screen} [data-action="back"]`);
  check(await visible("#titleScreen"), `${action} > Back returns to title`);
}
// Settings persist
await page.click('#titleScreen [data-action="settings"]');
await page.$eval("#volMusic", el => { el.value = "35"; el.dispatchEvent(new Event("input")); });
await page.$eval("#volAmbience", el => { el.value = "40"; el.dispatchEvent(new Event("input")); });
check(await page.evaluate(() => JSON.parse(localStorage.getItem("hh.settings")).ambience === 40), "ambience volume setting persists");
check(await page.evaluate(() => JSON.parse(localStorage.getItem("hh.settings")).music === 35), "music volume setting persists");
await page.click('#settingsScreen [data-action="back"]');
await page.click('#titleScreen [data-action="new"]');
await page.waitForTimeout(300);
check(await page.evaluate(() => __hh.state.menu === null), "New Game starts gameplay");
check(await visible("#hud"), "HUD visible in gameplay");
check(await page.evaluate(() => __hh.current()) === "costume", "route starts at Costume Crypt");

// Movement: hold W and confirm Chase actually moves.
const before = await page.evaluate(() => __hh.chasePos());
await page.keyboard.down("w");
await page.waitForFunction(b => { const p = __hh.chasePos(); return Math.hypot(p[0] - b[0], p[2] - b[2]) > 0.3; }, before, { timeout: 10000 }).catch(() => {});
await page.keyboard.up("w");
const after = await page.evaluate(() => __hh.chasePos());
check(Math.hypot(after[0] - before[0], after[2] - before[2]) > 0.3, "W key moves Chase");

// Route progression through all five stops via the real interaction key.
const expected = ["costume", "garage", "ward", "beacon", "safehouse"];
for (const stop of expected) {
  const cur = await page.evaluate(() => __hh.current());
  check(cur === stop, `objective is ${stop}`);
  await page.evaluate(t => __hh.placeAt(t), cur);
  await page.waitForTimeout(300);
  await page.keyboard.press("e");
  await page.waitForTimeout(400);
}
check(await page.evaluate(() => __hh.state.missionComplete), "mission completes at Safehouse");
await page.waitForFunction(() => document.getElementById("progressState")?.textContent.trim() === "5 / 5", null, { timeout: 15000 }).catch(() => {});
check((await page.$eval("#progressState", e => e.textContent)).trim() === "5 / 5", "progress shows 5 / 5");

// Pause menu
await page.keyboard.press("Escape"); await page.waitForTimeout(200);
check(await visible("#pauseScreen") && await page.evaluate(() => __hh.state.menu === "pause"), "Esc opens pause menu");
await page.click('#pauseScreen [data-action="settings"]');
check(await visible("#settingsScreen"), "pause > settings opens");
await page.click('#settingsScreen [data-action="back"]');
check(await visible("#pauseScreen"), "settings > Back returns to pause");
await page.click('#pauseScreen [data-action="resume"]'); await page.waitForTimeout(200);
check(await page.evaluate(() => __hh.state.menu === null), "Resume returns to gameplay");

// Save mid-route, reload, Continue restores progress and position.
await page.click('#pauseScreen [data-action="restart"]').catch(() => {});
await page.keyboard.press("r"); await page.waitForTimeout(300);
for (const stop of ["costume", "garage"]) { await page.evaluate(t => __hh.placeAt(t), stop); await page.waitForTimeout(200); await page.keyboard.press("e"); await page.waitForTimeout(300); }
const savedPos = await page.evaluate(() => __hh.chasePos());
await page.keyboard.press("Escape"); await page.click('#pauseScreen [data-action="save"]');
check((await page.$eval("#pauseStatus", e => e.textContent)).includes("saved"), "manual save reports success");
await page.reload();
await page.waitForFunction(() => window.__hh && __hh.state.menu === "title", null, { timeout: 60000 });
check(!(await page.$eval("#btnContinue", b => b.disabled)), "Continue enabled after saving");
await page.click('#titleScreen [data-action="continue"]'); await page.waitForTimeout(300);
const loadedPos = await page.evaluate(() => __hh.chasePos());
check(await page.evaluate(() => __hh.state.mission) === "ward", "Continue restores mission progress");
check(Math.hypot(loadedPos[0] - savedPos[0], loadedPos[2] - savedPos[2]) < 0.5, "Continue restores player position");

// Corrupt the primary save: Continue must fall back to the backup.
await page.keyboard.press("Escape"); await page.click('#pauseScreen [data-action="save"]');
await page.evaluate(() => localStorage.setItem("hh.save.v1", "{corrupt"));
await page.reload();
await page.waitForFunction(() => window.__hh && __hh.state.menu === "title", null, { timeout: 60000 });
check(!(await page.$eval("#btnContinue", b => b.disabled)), "corrupt primary: Continue still available");
await page.click('#titleScreen [data-action="continue"]'); await page.waitForTimeout(300);
check(await page.evaluate(() => ["garage", "ward"].includes(__hh.state.mission)), "corrupt primary recovers from backup");
await page.keyboard.press("Escape"); await page.click('#pauseScreen [data-action="title"]');
check(await visible("#titleScreen"), "Quit to Title returns to title");
await page.click('#titleScreen [data-action="new"]'); await page.waitForTimeout(300);
check(await page.evaluate(() => __hh.state.mission) === "costume", "New Game starts fresh");

// Audio: buses exist after a user gesture; ambience setting persists.
const au = await page.evaluate(() => __hh.audioState());
check(au.attached && ["music", "ambience", "sfx", "master"].every(b => au.buses.includes(b)), "audio engine attached with music/ambience/sfx buses");

check(await page.evaluate(() => __hh.cityKit()), "Blender city kit loaded (vehicles, buildings, props, textures)");

// Connectivity: every mission destination is reachable from spawn on foot (r 0.5) and by car (r 1.2).
const reach = await page.evaluate(() => {
  const res = {};
  for (const r of [0.5, 1.2]) {
    const S = 1, N = 110, off = 55, seen = new Uint8Array(N * N), q = [];
    const p = __hh.chasePos(); const sx = Math.round(p[0] + off), sz = Math.round(p[2] + off);
    seen[sz * N + sx] = 1; q.push([sx, sz]);
    while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N || seen[nz * N + nx]) continue; if (__hh.blockedAt(nx - off, nz - off, r)) { seen[nz * N + nx] = 2; continue; } seen[nz * N + nx] = 1; q.push([nx, nz]); } }
    // Indoor objectives: cars only need to reach the entrance (9 m); Chase walks in.
    const INDOOR = new Set(["safehouse", "candyForge", "costume", "garage", "ward", "mutation"]);
    res[r] = __hh.zoneTargets().map(zt => { const R = r >= 1 && INDOOR.has(zt.type) ? 9 : zt.r; for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) { const gx = Math.round(zt.x + x + off), gz = Math.round(zt.z + z + off); if (Math.hypot(x, z) <= R && seen[gz * N + gx] === 1) return null; } return zt.type; }).filter(Boolean);
  }
  return res;
});
check(reach["0.5"].length === 0, "all mission destinations reachable on foot " + JSON.stringify(reach["0.5"]));
check(reach["1.2"].length === 0, "all mission destinations reachable by car " + JSON.stringify(reach["1.2"]));
check(await page.evaluate(() => __hh.audioFx()) === 10, "candy, bomb, stun, menu, victory, vehicle and pause-duck sounds present");

// Driving: enter, accelerate, brake/reverse, steer, exit to a free spot.
await page.keyboard.press("r"); await page.waitForTimeout(300);
await page.evaluate(() => __hh.placeNearCar()); await page.waitForTimeout(200);
await page.keyboard.press("f"); await page.waitForTimeout(300);
check(await page.evaluate(() => __hh.state.driving), "F enters a parked vehicle");
const noRoute = await page.evaluate(() => __hh.zoneTargets().map(z => z.type).filter(t => !__hh.vehiclePath(t)?.length));
check(noRoute.length === 0, "driving guidance finds a car-sized route to every destination " + JSON.stringify(noRoute));
const c0 = await page.evaluate(() => __hh.chasePos());
await page.keyboard.down("w");
await page.waitForFunction(() => Math.abs(__hh.activeSpeed() || 0) > 4, null, { timeout: 15000 }).catch(() => {});
const vmax = Math.abs(await page.evaluate(() => __hh.activeSpeed()) || 0);
await page.keyboard.up("w");
check(vmax > 2, "W accelerates the vehicle (" + vmax.toFixed(1) + ")");
await page.keyboard.down("s");
await page.waitForFunction(v => (__hh.activeSpeed() ?? 99) < v - 1, vmax, { timeout: 15000 }).catch(() => {});
await page.keyboard.up("s");
const vAfterBrake = await page.evaluate(() => __hh.activeSpeed());
check(vAfterBrake !== null && vAfterBrake < vmax, "S brakes the vehicle (" + vAfterBrake?.toFixed?.(1) + ")");
const c1 = await page.evaluate(() => __hh.chasePos());
check(Math.hypot(c1[0] - c0[0], c1[2] - c0[2]) > 1, "vehicle actually travels");
await page.keyboard.press("f"); await page.waitForTimeout(300);
const ex = await page.evaluate(() => __hh.chasePos());
check(!(await page.evaluate(() => __hh.state.driving)), "F exits the vehicle");
check(!(await page.evaluate(([x, z]) => __hh.blockedAt(x, z), [ex[0], ex[2]])), "exit spot is not inside a wall");

// Restart and failure handling.
await page.keyboard.press("r"); await page.waitForTimeout(400);
check(await page.evaluate(() => __hh.state.mission === "costume" && !__hh.state.missionComplete), "R restarts the route");
await page.evaluate(() => { __hh.state.timeLeft = 0.01; });
await page.waitForFunction(() => __hh.state.missionFailed, null, { timeout: 15000 }).catch(() => {});
check(await page.evaluate(() => __hh.state.missionFailed), "timer expiry fails the mission");
await page.keyboard.press("r"); await page.waitForTimeout(400);
check(await page.evaluate(() => !__hh.state.missionFailed && __hh.state.timeLeft > 100), "R recovers from failure");

// Controls render and respond.
check(await page.$("#graphicsQuality") !== null, "graphics selector present");
await page.keyboard.press("Escape"); await page.click('#pauseScreen [data-action="controls"]');
check(await visible("#controlsScreen"), "pause > controls opens");
await page.click('#controlsScreen [data-action="back"]'); await page.click('#pauseScreen [data-action="resume"]');
check(await page.$("#renderScale") !== null, "resolution slider present");

}
check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(" | ")})`);
if (part !== "controller") await page.screenshot({ path: "tests/smoke.png" });
await browser.close();
server.close();
if (failures.length) { console.error(`${failures.length} check(s) failed`); process.exit(1); }
console.log(part === "all" ? "All smoke checks passed" : `Smoke part passed: ${part}`);
