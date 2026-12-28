// Runs a real-input test in an isolated Edge profile and cleans up only what it started.
// Usage: node tests/run-real-input.mjs <drive|walkthrough> [quality=low] [outDir]
// Set HEADED=1 to show the window.
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [test = "drive", quality = "low", outArg] = process.argv.slice(2);
if (!["drive", "walkthrough"].includes(test)) throw new Error("Unknown test: " + test);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.resolve(outArg || path.join(root, "private", "controller-evidence", `${test}-${quality}-${new Date().toISOString().replace(/[:.]/g, "-")}`));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary" };
const server = http.createServer(async (req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  try {
    if (!file.startsWith(root + path.sep)) throw new Error("outside root");
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }); res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(path.join(os.tmpdir(), "hhtest_"));
const cdp = 9400 + Math.floor(Math.random() * 400);
const edge = process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = spawn(edge, [
  `--user-data-dir=${profile}`, `--remote-debugging-port=${cdp}`, "--no-first-run", "--no-default-browser-check",
  "--autoplay-policy=no-user-gesture-required", "--window-size=1280,720",
  ...(process.env.HEADED ? [] : ["--headless=new"]),
  `http://127.0.0.1:${server.address().port}/index.html?dev&quality=${quality}`
], { stdio: "ignore" });
let code = 1;
try {
  code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, "tests", `${test}.mjs`), String(cdp), outDir], { stdio: "inherit" });
    child.on("exit", c => resolve(c ?? 1)); child.on("error", reject);
  });
} finally {
  // Only this browser's own process tree.
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(browser.pid), "/T", "/F"], { stdio: "ignore" }); else browser.kill();
  server.close();
  await new Promise(r => setTimeout(r, 1000));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {});
}
console.log("Evidence: " + outDir);
process.exit(code);
