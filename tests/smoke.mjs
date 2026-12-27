// Browser smoke/regression test. Serves the repo, loads the game with the
// dev-only QA harness, and checks boot, model load, controls, route
// progression, failure and restart. Run: node tests/smoke.mjs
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

const failures = [];
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failures.push(msg); };

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(m.text()); });

await page.goto(`http://localhost:${port}/index.html?dev&quality=low`);
await page.waitForFunction(() => window.__hh, null, { timeout: 60000 });
await page.waitForTimeout(1500);

check(await page.$eval("#modelState", e => e.textContent) === "Chase", "Chase GLB loads (not fallback rig)");
check(await page.evaluate(() => __hh.current()) === "costume", "route starts at Costume Crypt");

// Movement: hold W and confirm Chase actually moves.
const before = await page.evaluate(() => __hh.chasePos());
await page.keyboard.down("w"); await page.waitForTimeout(1500); await page.keyboard.up("w");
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
check((await page.$eval("#progressState", e => e.textContent)).trim() === "5 / 5", "progress shows 5 / 5");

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
check(await page.$("#renderScale") !== null, "resolution slider present");

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(" | ")})`);
await page.screenshot({ path: "tests/smoke.png" });
await browser.close();
server.close();
if (failures.length) { console.error(`${failures.length} check(s) failed`); process.exit(1); }
console.log("All smoke checks passed");
