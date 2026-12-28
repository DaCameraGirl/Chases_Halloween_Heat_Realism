import * as THREE from "three";
import { createWorld } from "./world.js?v=1.1.1";
import { SolidIndex, moveCircle, segmentHit, NavGrid } from "./physics.js?v=1.1.1";
import { loadCityAssets } from "./cityAssets.js?v=1.1.1";
import { GRAPHICS_PRESETS, nextAdaptiveScale, getGraphicsPresetName, setGraphicsPresetName } from "./graphics.js?v=1.1.1";
import { writeSave, readSave, hasSave } from "./save.js?v=1.1.1";
import * as audio from "./audio.js?v=1.1.1";
import { createChaseCharacter, applyChaseCostume, createNoFaceCharacter, costumeStyles } from "./character.js?v=1.1.1";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

const canvas = document.getElementById("scene");
const graphicsPresetName = getGraphicsPresetName();
const gfx = GRAPHICS_PRESETS[graphicsPresetName];
const renderer = new THREE.WebGLRenderer({ canvas, antialias: gfx.antialias, powerPreference: "high-performance" });
function readRenderScale() {
  try { const v = parseFloat(localStorage.getItem("hh.renderScale")); if (v >= 0.5 && v <= 1) return v; } catch { /* ignore */ }
  return gfx.renderScale;
}
let renderScale = readRenderScale();
let adaptiveScale = 1;
const basePixelRatio = () => Math.min(window.devicePixelRatio, gfx.pixelRatio) * renderScale * adaptiveScale;
renderer.setPixelRatio(basePixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
renderer.shadowMap.enabled = gfx.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
// The moon never moves and most casters are static, so the map is refreshed at gfx.shadowHz.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111a2b);
scene.fog = new THREE.FogExp2(0x1b2538, 0.0068);

// Scene Global Lighting Setup
// Low/Medium drop most point lights for performance, so they get stronger
// ambient moonlight to keep the night readable.
const ambientLight = new THREE.AmbientLight(0xa8b9ec, gfx.lampLights ? 3.0 : 4.2);
const hemiLight = new THREE.HemisphereLight(0xa9c4ff, 0x4a6648, gfx.lampLights ? 1.8 : 2.4);
scene.add(ambientLight, hemiLight);

const moonLight = new THREE.DirectionalLight(0xdbe7ff, 3.6);
moonLight.position.set(-20, 34, -18);
moonLight.castShadow = gfx.shadows;
moonLight.shadow.mapSize.width = gfx.shadowMapSize;
moonLight.shadow.mapSize.height = gfx.shadowMapSize;
moonLight.shadow.camera.near = 0.5;
moonLight.shadow.camera.far = 80;
const dShadow = 45;
moonLight.shadow.camera.left = -dShadow;
moonLight.shadow.camera.right = dShadow;
moonLight.shadow.camera.top = dShadow;
moonLight.shadow.camera.bottom = -dShadow;
moonLight.shadow.bias = -0.0006;
scene.add(moonLight);

const warmFill = new THREE.PointLight(0xffb56e, 1.8, 56, 2);
warmFill.position.set(-18, 8, 18);
scene.add(warmFill);

const coolStreetFill = new THREE.PointLight(0xa8d8ff, 1.18, 72, 2);
coolStreetFill.position.set(8, 9, -6);
scene.add(coolStreetFill);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 300);

let cityAssets = null;
try { cityAssets = await loadCityAssets(); } catch (e) { console.warn("City kit failed to load; using fallback geometry", e); }
const world = createWorld(scene, cityAssets);
const chase = await createChaseCharacter(scene);

// Wheel spin, front-wheel steering and body pitch/roll (suspension feel) for the Blender cars.
function animateCarRig(car, steerInput, dt) {
  const rig = car.rig; if (!rig) return;
  const v = car.speed || 0;
  const prevV = car._prevV ?? v; car._prevV = v;
  const accel = (v - prevV) / Math.max(dt, 1e-3);
  const prevA = car._prevAngle ?? car.angle; car._prevAngle = car.angle;
  const yawRate = (car.angle - prevA) / Math.max(dt, 1e-3);
  car._spin = ((car._spin || 0) + v * dt / 0.36) % (Math.PI * 2);
  car._steerVis = THREE.MathUtils.lerp(car._steerVis || 0, -steerInput * 0.5, Math.min(1, dt * 10));
  for (const w of rig.wheels) {
    w.spin.rotation.x = car._spin;
    if (w.front) w.steer.rotation.y = car._steerVis;
  }
  if (rig.body) {
    const pitch = THREE.MathUtils.clamp(-accel * 0.006, -0.045, 0.045);
    const roll = THREE.MathUtils.clamp(v * yawRate * 0.006, -0.05, 0.05);
    rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, pitch, Math.min(1, dt * 6));
    rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, roll, Math.min(1, dt * 6));
  }
}
const noFace = createNoFaceCharacter(scene);

// Configure shadow casting recursively for all meshes
// Only opaque, lit meshes cast shadows; light cones, glows and particles don't.
scene.traverse(node => {
  if (!node.isMesh) return;
  const mats = Array.isArray(node.material) ? node.material : [node.material];
  const opaqueLit = mats.every(mt => mt && !mt.transparent && !mt.isMeshBasicMaterial);
  node.castShadow = gfx.shadows && opaqueLit;
  node.receiveShadow = gfx.shadows && opaqueLit;
});
// Point-light cube shadows re-render the scene 6x per lamp per frame; the moon
// provides the scene's shadows instead.
for (const lamp of world.lamps) lamp.light.castShadow = false;

// Light budget. Forward rendering evaluates every light per pixel on every lit
// surface, so integrated GPUs need few lights. Emissive materials, light-pool
// decals and bloom keep the look; removed lights stay referenced by gameplay
// code (intensity changes on detached lights are harmless).
{
  const keep = new Set([warmFill, coolStreetFill, moonLight]);
  const candidates = [];
  scene.traverse(o => {
    if ((o.isPointLight || o.isSpotLight) && !keep.has(o) && !world.lamps.some(l => l.light === o)) candidates.push(o);
  });
  // Lights that are switched off (e.g. car underglow until bought) still cost.
  candidates.sort((x, y) => (y.intensity * (y.distance || 50)) - (x.intensity * (x.distance || 50)));
  const budget = gfx.extraLights ?? Infinity;
  candidates.forEach((light, i) => {
    if (i >= budget) light.parent?.remove(light);
  });
}

// On integrated GPUs every point light is evaluated per pixel on every lit
// surface. Low/Medium replace lamp point lights with additive light-pool
// decals (one shared texture), keeping the sodium-pool look at a fraction of
// the cost. High lights the nearest lamps for real (see updateActiveLights) and
// uses the decals for the rest.
{
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,170,100,0.85)");
  grad.addColorStop(0.45, "rgba(255,140,70,0.35)");
  grad.addColorStop(1, "rgba(255,120,50,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(c);
  poolTex.colorSpace = THREE.SRGBColorSpace;
  const poolGeo = new THREE.PlaneGeometry(9, 9);
  for (const lamp of world.lamps) {
    if (!gfx.lampLights) lamp.light.parent?.remove(lamp.light);
    const mat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
    const pool = new THREE.Mesh(poolGeo, mat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lamp.x + 0.9, 0.04, lamp.z);
    pool.renderOrder = 1;
    scene.add(pool);
    lamp.pool = pool;
  }
}

// Presets with activeLights keep a fixed number of the nearest lights on. The count
// must not vary: three.js recompiles every lit material when it does.
const managedLights = { point: [], spot: [] };
if (gfx.activeLights) {
  const fixed = new Set([warmFill, coolStreetFill]);
  scene.traverse(o => {
    if (fixed.has(o)) return;
    if (o.isPointLight) managedLights.point.push(o); else if (o.isSpotLight) managedLights.spot.push(o);
  });
}
const _lightPos = new THREE.Vector3();
let lightTimer = 0, shadowTimer = 0;
function updateActiveLights(center) {
  for (const kind of ["point", "spot"]) {
    const list = managedLights[kind];
    for (const l of list) {
      l.getWorldPosition(_lightPos);
      // Unlit lights (e.g. underglow not bought yet) go last; a small bonus for lit ones prevents flicker.
      l.userData.rank = _lightPos.distanceTo(center) - (l.visible ? 1.5 : 0) + (l.intensity > 0.01 ? 0 : 1000);
    }
    list.sort((a, b) => a.userData.rank - b.userData.rank);
    list.forEach((l, i) => { l.visible = i < gfx.activeLights[kind]; });
  }
  for (const lamp of world.lamps) if (lamp.pool) lamp.pool.visible = !lamp.light.visible;
}
let adaptTime = 0, adaptFrames = 0;
function updateAdaptiveResolution(dt) {
  if (!gfx.minScale || document.hidden || dt >= 0.25) { adaptTime = adaptFrames = 0; return; } // skip loads and tab switches
  adaptTime += dt; adaptFrames++;
  if (adaptTime < 1.5) return;
  const next = nextAdaptiveScale(adaptiveScale, adaptTime / adaptFrames * 1000, gfx.minScale);
  adaptTime = adaptFrames = 0;
  if (Math.abs(next - adaptiveScale) < 0.005) return;
  adaptiveScale = next;
  renderer.setPixelRatio(basePixelRatio());
  composer.setPixelRatio(basePixelRatio());
}
function updateRenderBudget(dt) {
  updateAdaptiveResolution(dt);
  if (gfx.shadows && (shadowTimer -= dt) <= 0) { shadowTimer = 1 / gfx.shadowHz; renderer.shadowMap.needsUpdate = true; }
  if (gfx.activeLights && (lightTimer -= dt) <= 0) { lightTimer = 0.25; updateActiveLights(chase.group.position); }
}

// POST PROCESSING EFFECT COMPOSER SETUP
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.32,
  0.4,
  0.9
);
// Bloom is a blur, so it does not need the full frame resolution.
bloomPass.setSize = (w, h) => UnrealBloomPass.prototype.setSize.call(bloomPass, Math.max(2, Math.round(w * (gfx.bloomScale ?? 1))), Math.max(2, Math.round(h * (gfx.bloomScale ?? 1))));
if (new URLSearchParams(location.search).has("dev")) document.body.classList.add("dev-mode");

const HorrorGlitchShader = {
  uniforms: {
    tDiffuse: { value: null },
    amount: { value: 0.0 },
    time: { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float amount;
    uniform float time;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      if (amount > 0.05) {
        uv.x += sin(uv.y * 70.0 + time * 12.0) * 0.015 * amount;
        uv.y += cos(uv.x * 60.0 + time * 10.0) * 0.012 * amount;
      }
      vec4 color = texture2D(tDiffuse, uv);
      if (amount > 0.05) {
        vec4 colorR = texture2D(tDiffuse, uv + vec2(0.012 * amount, 0.0));
        color.r = colorR.r;
        color.g = color.g * (1.0 - amount * 0.4);
        color.b = color.b * (1.0 - amount * 0.45);
      }
      gl_FragColor = color;
    }
  `
};

const glitchPass = new ShaderPass(HorrorGlitchShader);

const composer = new EffectComposer(renderer);
composer.addPass(renderPass);
composer.addPass(bloomPass);
bloomPass.enabled = gfx.bloom;
composer.addPass(glitchPass);
// Tone mapping + sRGB at the end of the chain so every preset shares the ACES response
// (without it, bright surfaces clipped to white and bloom blew them out).
composer.addPass(new OutputPass());

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// Spawn point
const spawn = new THREE.Vector3(-18, 0, 18);
chase.group.position.copy(spawn);

// No-Face mask adjustment for parody gameplay style
const noFaceMask = new THREE.Mesh(
  new THREE.SphereGeometry(0.22, 12, 12),
  new THREE.MeshStandardMaterial({ color: 0xe7e7e1, emissive: 0x7a7a7a, emissiveIntensity: 0.18, roughness: 0.55 })
);
noFaceMask.position.set(0, 2.35, 0.29);
noFace.group.add(noFaceMask);

const hud = {
  objectiveTitle: document.getElementById("objectiveTitle"),
  objectiveHint: document.getElementById("objectiveHint"),
  modelState: document.getElementById("modelState"),
  markerState: document.getElementById("markerState"),
  viewState: document.getElementById("viewState"),
  timerState: document.getElementById("timerState"),
  progressState: document.getElementById("progressState"),
  missionState: document.getElementById("missionState"),
  healthBar: document.getElementById("healthBar"),
  fearBar: document.getElementById("fearBar"),
  staminaBar: document.getElementById("staminaBar"),
  cashValue: document.getElementById("cashValue"),
  candyValue: document.getElementById("candyValue"),
  eggValue: document.getElementById("eggValue"),
  promptCard: document.getElementById("promptCard"),
  promptText: document.getElementById("promptText"),
  overlay: document.getElementById("screenOverlay") || document.getElementById("missionOverlay"),
  overlayEyebrow: document.getElementById("overlayEyebrow"),
  overlayTitle: document.getElementById("overlayTitle"),
  overlayDesc: document.getElementById("overlayDesc") || document.getElementById("overlayText"),
  restartBtn: document.getElementById("restartBtn") || document.getElementById("restartWin"),
  vignette: document.getElementById("vignette"),
  flash: document.getElementById("flash"),
  debugKeys: document.getElementById("debugKeys"),
  btnThrow: document.getElementById("btnThrow"),
  btnInteract: document.getElementById("btnInteract"),
  alertMsg: document.getElementById("alertMsg")
};

if (hud.modelState) {
  hud.modelState.textContent = chase.modelLabel ?? (chase.isFallback ? "Starter Rig" : "Custom Model");
}

const state = {
  health: 100,
  fear: 8,
  stamina: 100,
  reviewMode: false,
  missionDuration: 120,
  timeLeft: 120,
  missionComplete: false,
  missionFailed: false,
  cash: 0,
  candy: 0,
  inventory: {
    candyCorn: 0,
    chocolateSkull: 0,
    gummyWorm: 0,
    sourPumpkin: 0
  },
  eggs: 12,
  driving: false,
  activeCar: null,
  carUpgrades: { underglow: "none", engine: 1, armor: 1, nitro: false },
  activeWeapon: "bomb",
  ammo: { gatling: 0, mine: 0 },
  screamerTimer: 0,
  hits: 0,
  costumeIndex: 0,
  story: {
    disguise: false,
    keys: false,
    ward: false,
    beacon: false
  },
  upgrades: {
    stickyEggs: false,
    costume: false,
    sprintBoost: false,
    ward: false
  },
  mission: "costume", // "costume" -> "garage" -> "ward" -> "beacon" -> "escape"
  noFaceStunTimer: 0,
  lightningTimer: 6,
  hitSoundCooldown: 0,
  lastDamageTime: 0,
  toastTimer: 0,
  radioTimer: 0,
  menu: "title",
  menuStack: []
};
const BASE_EXPOSURE = 1.6;

// Player settings (persisted separately from saves).
const SETTINGS_KEY = "hh.settings";
const settings = Object.assign(
  { master: 80, music: 60, ambience: 70, sfx: 85, brightness: 130, camSensitivity: 100, padSensitivity: 100, padDeadzone: 18, camDistance: 4.6, invertY: false, reduceFlashes: false, showTouch: matchMedia("(pointer: coarse)").matches },
  (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; } })()
);
function persistSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ } }

const input = {
  forward: 0,
  strafe: 0,
  turn: 0,
  sprint: false,
  dragging: false,
  leftMouseDown: false,
  keyboardWPressed: false,
  yaw: Math.PI,
  pitch: 0.14,
  lastX: 0,
  lastY: 0
};
let inputDevice = "keyboard";
function setInputDevice(device) {
  if (inputDevice === "gamepad" && device !== "gamepad") {
    input.forward = 0; input.strafe = 0; input.sprint = false;
  }
  inputDevice = device;
  document.body.classList.toggle("has-gamepad", device === "gamepad");
}

const clock = new THREE.Clock();
const move = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

// ---- Collision / navigation (js/physics.js). The controller is independent of the visual mesh.
const CHASE_RADIUS = 0.42;
const NOFACE_RADIUS = 0.5;
let _solidIndex = null, _solidCount = -1, _nav = null, _navCount = -1;
function solidIndex() {
  if (!_solidIndex || world.solids.length !== _solidCount) { _solidIndex = new SolidIndex(world.solids); _solidCount = world.solids.length; }
  return _solidIndex;
}
function navGrid() {
  if (!_nav || world.solids.length !== _navCount) { _nav = new NavGrid(world.solids, { agentRadius: 0.45 }); _navCount = world.solids.length; }
  return _nav;
}
// Driving routes need the car's own clearance (collision circles are r 1.0), doorway
// barriers and other cars, so they cannot reuse Chase's pedestrian grid.
const CAR_NAV_RADIUS = 1.25;
const INDOOR_ZONES = new Set(["safehouse", "candyForge", "costume", "garage", "ward", "mutation"]);
function vehiclePath(car, zone) {
  const p = car.group.position, t = zone.ring.position;
  const nav = new NavGrid(world.solids, { agentRadius: CAR_NAV_RADIUS, vehicle: true, ignoreCar: car });
  // Indoor objectives: park outside, then walk in.
  return nav.path(p.x, p.z, t.x, t.z, { goalRadius: INDOOR_ZONES.has(zone.type) ? 8 : zone.radius + 1 });
}
// Camera state: smoothed distance, last manual input time (for auto-recentre).
const cam = { cur: 4.6, lastInput: -10, init: false };
function markCameraInput() { cam.lastInput = clock.elapsedTime; }

// Active gameplay object arrays
const activeBombs = [];
const activeParticles = [];
const enemyVelocity = new THREE.Vector3();
let activeMines = [];

// TARGETING ARROW MESH
const targetArrow = new THREE.Group();
const arrowBody = new THREE.Mesh(
  new THREE.ConeGeometry(0.24, 0.9, 12),
  new THREE.MeshStandardMaterial({ color: 0xffd264, emissive: 0xffac39, emissiveIntensity: 0.9, roughness: 0.35 })
);
arrowBody.rotation.x = Math.PI;
arrowBody.position.y = 3.95;
targetArrow.add(arrowBody);

const arrowRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.38, 0.06, 10, 24),
  new THREE.MeshBasicMaterial({ color: 0x7cf4da, transparent: true, opacity: 0.85 })
);
arrowRing.rotation.x = Math.PI / 2;
arrowRing.position.y = 3.34;
targetArrow.add(arrowRing);
scene.add(targetArrow);

// PROCEDURAL TOAST NOTIFICATION CONTAINER
let toastEl = document.getElementById("toast");
if (!toastEl) {
  toastEl = document.createElement("div");
  toastEl.id = "toast";
  toastEl.style.cssText = "position: fixed; left: 50%; bottom: 120px; transform: translate(-50%, 12px); padding: 12px 18px; border-radius: 999px; background: rgba(8, 12, 25, 0.88); border: 1px solid rgba(124, 244, 218, 0.24); color: #fff; font-family: monospace; font-size: 13px; font-weight: bold; pointer-events: none; opacity: 0; transition: opacity 120ms linear, transform 120ms linear; z-index: 10000;";
  document.body.appendChild(toastEl);
}

function showToast(text) {
  toastEl.textContent = text;
  toastEl.style.opacity = "1";
  toastEl.style.transform = "translate(-50%, 0)";
  state.toastTimer = 2.2;
}

function hideToast() {
  toastEl.style.opacity = "0";
  toastEl.style.transform = "translate(-50%, 12px)";
}

function setRadio(text) {
  if (hud.alertMsg) {
    hud.alertMsg.textContent = text;
  }
  state.radioTimer = 6.0;
}

// PROCEDURAL AUDIO SYSTEM
const listener = {
  ctx: null,
  gain: null,
  musicGain: null,
  musicTimer: null,
  musicStep: 0
};

function ensureAudio() {
  if (listener.ctx) {
    if (listener.ctx.state === "suspended") {
      listener.ctx.resume();
    }
    return;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  listener.ctx = new AudioContextClass();
  
  listener.gain = listener.ctx.createGain();
  listener.gain.gain.value = 0.38;
  listener.gain.connect(listener.ctx.destination);

  listener.musicGain = listener.ctx.createGain();
  listener.musicGain.gain.value = 1.45;
  listener.musicGain.connect(listener.gain);

  audio.attachAudio(listener.ctx, listener.gain, listener.musicGain);
  listener.sfxGain = audio.getBuses().sfx;
  applyAudioSettings();
}

function playTone(freq, freqEnd, duration, type = "sine", vol = 0.4) {
  ensureAudio();
  if (!listener.ctx) return;
  const osc = listener.ctx.createOscillator();
  const gain = listener.ctx.createGain();
  const now = listener.ctx.currentTime;
  
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + duration);
  }
  
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(vol, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  
  osc.connect(gain);
  gain.connect(listener.sfxGain || listener.gain);
  
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playMusicVoice(freq, freqEnd, duration, type = "triangle", vol = 0.06, attack = 0.08) {
  if (!listener.ctx || !listener.musicGain) return;
  const osc = listener.ctx.createOscillator();
  const gain = listener.ctx.createGain();
  const now = listener.ctx.currentTime;
  
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(10, freqEnd), now + duration);
  
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(vol, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  
  osc.connect(gain);
  gain.connect(listener.musicGain);
  
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function startSpookyMusic() {
  if (listener.ctx) {
    if (listener.ctx.state === "suspended") listener.ctx.resume();
    audio.startMusic();
    audio.startAmbience();
  }
  return;
  // eslint-disable-next-line no-unreachable
  if (!listener.ctx || listener.musicTimer) return;
  if (listener.ctx.state === "suspended") {
    listener.ctx.resume();
  }
  const bassline = [146.83, 174.61, 130.81, 164.81, 146.83, 196.0, 130.81, 174.61];
  const melody = [293.66, 261.63, 246.94, 220.0, 261.63, 329.63, 246.94, 293.66];
  const accent = [440.0, 392.0, 369.99, 329.63, 392.0, 493.88, 369.99, 440.0];

  const pulse = () => {
    const step = listener.musicStep % bassline.length;
    playMusicVoice(bassline[step], bassline[step] * 0.985, 1.5, "sawtooth", 0.22, 0.08);
    playMusicVoice(melody[step], melody[step] * 1.01, 0.82, "triangle", 0.13, 0.03);
    if (step % 2 === 0) {
      playMusicVoice(accent[step], accent[step] * 1.03, 0.48, "square", 0.08, 0.02);
    }
    if (step === 3 || step === 7) {
      playMusicVoice(accent[step] * 0.5, accent[step] * 0.48, 1.9, "sine", 0.09, 0.12);
    }
    listener.musicStep += 1;
  };

  pulse();
  listener.musicTimer = window.setInterval(pulse, 900);
}

function soundPickup() { if (audio.isAttached()) audio.candy(); else playTone(520, 1040, 0.15, "triangle", 0.2); }
function soundHit() { if (audio.isAttached()) audio.stun(); else playTone(180, 80, 0.25, "sawtooth", 0.35); }
function soundUpgrade() {
  playTone(330, 660, 0.2, "sine", 0.25);
  setTimeout(() => playTone(495, 990, 0.25, "sine", 0.2), 80);
}
function soundFail() { playTone(220, 70, 0.45, "square", 0.3); }
function soundThunder() { audio.thunder(Math.random()); }

// WEATHER: RAIN PARTICLES
const rainCount = 1200;
const rainGeometry = new THREE.BufferGeometry();
const rainPositions = new Float32Array(rainCount * 3);
const rainVelocities = [];

for (let i = 0; i < rainCount; i++) {
  rainPositions[i * 3] = (Math.random() - 0.5) * 80;
  rainPositions[i * 3 + 1] = Math.random() * 25 + 2;
  rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 80;
  rainVelocities.push(12 + Math.random() * 8);
}
rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));

const rainMaterial = new THREE.PointsMaterial({
  color: 0x8be8db,
  size: 0.06,
  transparent: true,
  opacity: 0.45,
  sizeAttenuation: true
});
const rain = new THREE.Points(rainGeometry, rainMaterial);
scene.add(rain);

function updateRain(dt) {
  const positions = rainGeometry.attributes.position.array;
  for (let i = 0; i < rainCount; i++) {
    positions[i * 3 + 1] -= rainVelocities[i] * dt;
    if (positions[i * 3 + 1] <= 0) {
      positions[i * 3] = (Math.random() - 0.5) * 80 + chase.group.position.x;
      positions[i * 3 + 1] = 25;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 80 + chase.group.position.z;
    }
  }
  rainGeometry.attributes.position.needsUpdate = true;
}

// HUD & GAMEPLAY OVERLAY UTILS
function setReviewOrbitDefaults() {
  input.yaw = Math.PI;
  input.pitch = 0.14;
}

function getLookForwardBasis() {
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  dir.y = 0;
  dir.normalize();
  return dir;
}

function getLookRightBasis() {
  const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  dir.y = 0;
  dir.normalize();
  return dir;
}

function smoothstep(edge0, edge1, value) {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function currentMissionZone() {
  if (state.mission === "costume") return world.zones.find(z => z.type === "costume");
  if (state.mission === "garage") return world.zones.find(z => z.type === "garage");
  if (state.mission === "ward") return world.zones.find(z => z.type === "ward");
  if (state.mission === "beacon") return world.zones.find(z => z.type === "beacon");
  if (state.mission === "escape") return world.zones.find(z => z.type === "safehouse");
  return null;
}

function currentObjectiveTarget() {
  const zone = currentMissionZone();
  return zone ? zone.ring.position : spawn;
}

function missionProgress() {
  if (state.mission === "costume") return 0;
  if (state.mission === "garage") return 1;
  if (state.mission === "ward") return 2;
  if (state.mission === "beacon") return 3;
  if (state.mission === "escape") return 4;
  return 5;
}

function setOverlay(eyebrow, title, desc) {
  if (hud.overlayEyebrow) hud.overlayEyebrow.textContent = eyebrow;
  if (hud.overlayTitle) hud.overlayTitle.textContent = title;
  if (hud.overlayDesc) hud.overlayDesc.textContent = desc;
  if (hud.overlay) hud.overlay.classList.remove("hidden");
}

function hideOverlay() {
  if (hud.overlay) hud.overlay.classList.add("hidden");
}

function completeMission() {
  if (state.missionComplete) return;
  state.missionComplete = true;
  state.ended = true;
  audio.sting("complete");
  setTimeout(() => audio.victory(), 900);
  setOverlay(
    "Mission Complete",
    "Safehouse Secured!",
    `Chase made it home alive with $${state.cash} cash, all ${state.candy} loot stashes, and survived No-Face's chase.`
  );
}

function failMission(reason = "The timer ran out.") {
  if (state.missionFailed) return;
  state.missionFailed = true;
  state.ended = true;
  state.screamerTimer = 1.6; // High intensity glitch on death!
  audio.sting("fail");
  setOverlay(
    "Game Over",
    "Chase Was Caught",
    `${reason} Press R to reset Chase and try again.`
  );
}

function refreshHUD() {
  const zone = currentMissionZone();
  if (hud.objectiveTitle) {
    if (state.missionComplete) {
      hud.objectiveTitle.textContent = "Mission Complete";
    } else if (state.missionFailed) {
      hud.objectiveTitle.textContent = "Retry The Route";
    } else if (zone) {
      hud.objectiveTitle.textContent = `Reach ${zone.label}`;
    }
  }
  
  if (hud.objectiveHint) {
    if (state.missionComplete) {
      hud.objectiveHint.textContent = "Chase made all five stops. Press R to run it again.";
    } else if (state.missionFailed) {
      hud.objectiveHint.textContent = "No-Face caught up with Chase. Press R to restart the route from the safehouse.";
    } else if (state.mission === "costume") {
      hud.objectiveHint.textContent = "Sneak to Costume Crypt and put on your Halloween fit to start the route.";
    } else if (state.mission === "garage") {
      hud.objectiveHint.textContent = "Break into Hearse Garage and hotwire the hearse keys.";
    } else if (state.mission === "ward") {
      hud.objectiveHint.textContent = "Head to Hex Market and extract the ancient ward protection sigil.";
    } else if (state.mission === "beacon") {
      hud.objectiveHint.textContent = "Go to the street center and light the Ritual Beacon before No-Face blocks you.";
    } else {
      hud.objectiveHint.textContent = "Escape back to the Safehouse! No-Face is fully raged and hunting.";
    }
  }

  if (hud.markerState) hud.markerState.textContent = zone?.label ?? "Route Cleared";
  if (hud.viewState) hud.viewState.textContent = state.reviewMode ? "Character Review" : "Third Person";
  if (hud.timerState) hud.timerState.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
  if (hud.progressState) hud.progressState.textContent = `${state.missionComplete ? 5 : missionProgress()} / 5`;
  if (hud.missionState) hud.missionState.textContent = state.missionComplete ? "Won" : state.missionFailed ? "Failed" : "Live";
  
  if (hud.healthBar) hud.healthBar.style.width = `${state.health}%`;
  if (hud.fearBar) hud.fearBar.style.width = `${state.fear}%`;
  if (hud.staminaBar) hud.staminaBar.style.width = `${state.stamina}%`;

  if (hud.cashValue) hud.cashValue.textContent = `$${state.cash}`;
  if (hud.candyValue) hud.candyValue.textContent = `Candy ${state.candy}/6`;
  if (hud.eggValue) {
    if (state.activeWeapon === "bomb") {
      hud.eggValue.textContent = `${state.eggs} Bombs`;
    } else if (state.activeWeapon === "gatling") {
      hud.eggValue.textContent = `${state.ammo.gatling} Rounds`;
    } else {
      hud.eggValue.textContent = `${state.ammo.mine} Mines`;
    }
  }
  if (hud.debugKeys) hud.debugKeys.textContent = state.driving ? "Driving" : `F:${input.forward} S:${input.strafe}`;

  // Fear & health vignette check
  const distToEnemy = noFace ? chase.group.position.distanceTo(noFace.group.position) : 999;
  if (hud.vignette) {
    if (state.health < 35 || state.fear > 70 || (distToEnemy < 7 && !state.ended)) {
      hud.vignette.className = "danger";
    } else {
      hud.vignette.className = "";
    }
  }
}

function resetGame() {
  audio.setEngine(false);
  state.toastTimer = 0;
  hideToast();
  state.ended = false;
  state.win = false;
  state.health = 100;
  state.fear = 8;
  state.stamina = 100;
  state.cash = 0;
  state.candy = 0;
  state.inventory = {
    candyCorn: 0,
    chocolateSkull: 0,
    gummyWorm: 0,
    sourPumpkin: 0
  };
  state.eggs = 12;
  state.driving = false;
  state.activeCar = null;
  state.activeWeapon = "bomb";
  state.ammo = { gatling: 0, mine: 0 };
  state.carUpgrades = { underglow: "none", engine: 1, armor: 1, nitro: false };
  state.screamerTimer = 0;
  state.hits = 0;
  state.costumeIndex = 0;
  state.story.disguise = false;
  state.story.keys = false;
  state.story.ward = false;
  state.story.beacon = false;
  state.upgrades = { stickyEggs: false, costume: false, sprintBoost: false, ward: false };
  state.mission = "costume";
  state.timeLeft = state.missionDuration;
  state.missionComplete = false;
  state.missionFailed = false;
  state.noFaceStunTimer = 0;

  chase.group.position.copy(spawn);
  chase.group.rotation.y = Math.PI;
  chase.group.visible = true;
  applyChaseCostume(chase, 0);

  if (noFace) {
    noFace.group.position.set(30, 0, -25);
  }
  state.nfPath = null; state.nfRepath = 0; state.nfLastSeen = null; state.noFaceLostTimer = 0; state.pursuit = "hunting";
  enemyVelocity.set(0, 0, 0);
  state.guidePath = null; state.guideTimer = 0;
  chase.currentSpeed = 0; chase.blockedTime = 0; chase.seated = false;
  resetCamera();

  // Reset cars
  world.cars.forEach(car => {
    car.speed = 0;
    car.angle = car.rotation;
    car.group.position.set(car.x, 0, car.z);
    car.group.rotation.y = car.rotation;
    car.underglow.intensity = 0;
    world.updateCarSolid(car);
  });

  // Reset stashes
  world.candies.forEach(candy => {
    candy.collected = false;
    candy.group.visible = true;
  });

  // Clear bombs
  activeBombs.forEach(b => scene.remove(b.mesh));
  activeBombs.length = 0;

  activeMines.forEach(m => scene.remove(m.mesh));
  activeMines.length = 0;

  hideOverlay();
  refreshHUD();
}

// BOMB THROWING MECHANIC
function throwCandyBomb() {
  if (state.ended || state.eggs <= 0 || state.reviewMode) return;

  state.eggs--;
  refreshHUD();

  const geom = new THREE.SphereGeometry(state.upgrades.stickyEggs ? 0.22 : 0.18, 12, 12);
  const mat = new THREE.MeshStandardMaterial({
    color: state.upgrades.stickyEggs ? 0xff8f3d : 0xff8b2b,
    emissive: state.upgrades.stickyEggs ? 0xff3b00 : 0xff5500,
    emissiveIntensity: 3,
    roughness: 0.2
  });
  const mesh = new THREE.Mesh(geom, mat);

  const spawnPos = chase.group.position.clone().add(new THREE.Vector3(0, 1.8, 0));
  mesh.position.copy(spawnPos);
  scene.add(mesh);

  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  direction.y = Math.max(direction.y, -0.12);
  direction.normalize();
  // Aim assist: throws within 45 degrees of a nearby No-Face home in on him.
  if (noFace) {
    const toEnemy = noFace.group.position.clone().add(new THREE.Vector3(0, 1.6, 0)).sub(spawnPos);
    const dist = toEnemy.length();
    toEnemy.normalize();
    if (dist < 14 && direction.dot(toEnemy) > Math.cos(Math.PI / 4)) {
      direction.copy(toEnemy);
      direction.y += 0.08 + dist * 0.012; // slight lob for arc
      direction.normalize();
    }
  }

  const speed = state.upgrades.stickyEggs ? 20.0 : 13.8;
  const velocity = direction.multiplyScalar(speed);
  velocity.y += 1.4;

  activeBombs.push({
    mesh,
    velocity,
    position: mesh.position
  });

  audio.bombThrow();
}

function spawnExplosion(pos) {
  audio.bombBurst();
  const count = 15;
  const geom = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb743, transparent: true, opacity: 0.9 });

  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geom, mat.clone());
    mesh.position.copy(pos);
    scene.add(mesh);

    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 5,
      Math.random() * 4 + 1,
      (Math.random() - 0.5) * 5
    );

    activeParticles.push({
      mesh,
      velocity: vel,
      life: 0.45
    });
  }
}

function shootGatling() {
  if (state.ended || state.ammo.gatling <= 0 || state.reviewMode) return;
  state.ammo.gatling--;
  refreshHUD();

  // Candy corn projectile: yellow cone
  const geom = new THREE.ConeGeometry(0.06, 0.22, 6);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffea00 });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.rotation.x = Math.PI / 2;

  const spawnPos = chase.group.position.clone().add(new THREE.Vector3(0, state.driving ? 0.9 : 1.8, 0));
  mesh.position.copy(spawnPos);
  scene.add(mesh);

  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  direction.normalize();

  const speed = 35.0;
  const velocity = direction.multiplyScalar(speed);

  activeBombs.push({
    mesh,
    velocity,
    position: mesh.position,
    type: "bullet"
  });

  playTone(880, 520, 0.08, "triangle", 0.12);
}

function dropGummyMine() {
  if (state.ended || state.ammo.mine <= 0 || state.reviewMode) return;
  state.ammo.mine--;
  refreshHUD();

  // Pink gummy ring mine
  const geom = new THREE.TorusGeometry(0.72, 0.08, 6, 20);
  const mat = new THREE.MeshBasicMaterial({ color: 0xff33aa, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.copy(chase.group.position);
  mesh.position.y = 0.04;
  scene.add(mesh);

  activeMines.push({
    mesh,
    position: mesh.position,
    life: 25.0
  });

  playTone(400, 720, 0.15, "triangle", 0.2);
  showToast("Dropped Gummy Web Mine!");
}

function triggerActiveWeapon() {
  if (state.activeWeapon === "bomb") {
    throwCandyBomb();
  } else if (state.activeWeapon === "gatling") {
    shootGatling();
  } else if (state.activeWeapon === "mine") {
    dropGummyMine();
  }
}

function triggerCauldronBurst(pos) {
  const count = 48;
  const colors = [0x76ff03, 0xaa00ff, 0xffa500]; // Neon green, warlock purple, witch orange
  for (let i = 0; i < count; i++) {
    const geom = new THREE.SphereGeometry(0.14 + Math.random() * 0.22, 6, 6);
    const color = colors[Math.floor(Math.random() * colors.length)];
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(geom, mat);
    
    mesh.position.copy(pos);
    mesh.position.x += (Math.random() - 0.5) * 0.8;
    mesh.position.z += (Math.random() - 0.5) * 0.8;
    scene.add(mesh);

    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 3.5,
      1.8 + Math.random() * 2.8,
      (Math.random() - 0.5) * 3.5
    );

    activeParticles.push({
      mesh,
      velocity: vel,
      life: 0.9 + Math.random() * 0.6
    });
  }
}

function spawnFootstepParticle(pos, sprinting) {
  const geom = new THREE.BoxGeometry(0.08, 0.03, 0.08);
  const color = Math.random() > 0.5 ? 0xcc6633 : 0xaa5522; // Autumn leaves colors
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
  const mesh = new THREE.Mesh(geom, mat);
  
  mesh.position.copy(pos);
  mesh.position.x += (Math.random() - 0.5) * 0.45;
  mesh.position.z += (Math.random() - 0.5) * 0.45;
  mesh.position.y = 0.03 + Math.random() * 0.05;
  
  scene.add(mesh);
  
  const vel = new THREE.Vector3(
    (Math.random() - 0.5) * 1.5,
    Math.random() * 2.2 + 0.6,
    (Math.random() - 0.5) * 1.5
  );
  
  activeParticles.push({
    mesh,
    velocity: vel,
    life: 0.35 + Math.random() * 0.2
  });
}

function updatePhysics(dt) {
  // Update bombs
  for (let i = activeBombs.length - 1; i >= 0; i--) {
    const bomb = activeBombs[i];
    
    if (bomb.type === "bullet") {
      bomb.position.addScaledVector(bomb.velocity, dt);
    } else {
      bomb.velocity.y -= 12 * dt;
      bomb.position.addScaledVector(bomb.velocity, dt);
    }

    const hitRadius = bomb.type === "bullet" ? 1.15 : (state.upgrades.stickyEggs ? 2.6 : 1.8);
    // Hit test against No-Face's body (a vertical capsule ~3 units tall), not
    // his feet: horizontal distance counts while the bomb is within his height.
    let distToNoFace = 999;
    if (noFace) {
      const hx = bomb.position.x - noFace.group.position.x, hz = bomb.position.z - noFace.group.position.z;
      const horiz = Math.hypot(hx, hz);
      const y = bomb.position.y - noFace.group.position.y;
      distToNoFace = y > -0.2 && y < 3.4 ? horiz : Math.hypot(horiz, y < 0 ? y : y - 3.4);
    }

    if (bomb.position.y <= 0.05 || distToNoFace < hitRadius || bomb.position.length() > 140) {
      if (bomb.type === "bullet") {
        scene.remove(bomb.mesh);
        activeBombs.splice(i, 1);
        if (distToNoFace < hitRadius) {
          // Pushback No-Face slightly
          enemyVelocity.copy(new THREE.Vector3(
            noFace.group.position.x - chase.group.position.x,
            0,
            noFace.group.position.z - chase.group.position.z
          ).normalize().multiplyScalar(2.0));
          state.noFaceStunTimer = Math.max(state.noFaceStunTimer, 0.4);
          playTone(440, 220, 0.08, "sine", 0.15);
          showToast("Gatling Hit!");
        }
      } else {
        spawnExplosion(bomb.position);
        scene.remove(bomb.mesh);
        activeBombs.splice(i, 1);

        if (distToNoFace < hitRadius) {
          state.hits += 1;
          state.cash += state.hits % 3 === 0 ? 90 : 20;
          state.noFaceStunTimer = state.upgrades.ward ? 3.6 : 2.2; state.noFaceRecoil = false;
          enemyVelocity.copy(new THREE.Vector3(
            noFace.group.position.x - chase.group.position.x,
            0,
            noFace.group.position.z - chase.group.position.z
          ).normalize().multiplyScalar(6.5));
          
          soundHit();
          showToast(state.hits % 3 === 0 ? "Direct hit! Payout Bonus!" : "Stunned No-Face!");
          setRadio("Good hit. No-Face is staggered.");
        } else {
          playTone(320, 100, 0.2, "sine", 0.2);
        }
      }
      continue;
    }
  }

  // Update particles
  for (let i = activeParticles.length - 1; i >= 0; i--) {
    const p = activeParticles[i];
    p.life -= dt;
    p.velocity.y -= 9.8 * dt;
    p.mesh.position.addScaledVector(p.velocity, dt);
    p.mesh.material.opacity = p.life / 0.45;

    if (p.life <= 0) {
      scene.remove(p.mesh);
      // Free GPU buffers; particles are short-lived and spawn every frame.
      p.mesh.geometry?.dispose();
      p.mesh.material?.dispose();
      activeParticles.splice(i, 1);
    }
  }
}

// MOVEMENT WITH SLIDING COLLISION
function applyMovement(dt) {
  if (state.ended) return;

  if (state.driving && state.activeCar) {
    const car = state.activeCar;
    const accelInput = input.forward;
    const steerInput = input.strafe;

    if (Math.abs(car.speed) > 0.1) {
      const steerDir = car.speed > 0 ? 1 : -1;
      car.angle -= steerInput * dt * 2.2 * steerDir;
      car.group.rotation.y = car.angle;
    }

    const baseAccel = 11.5;
    const engineBonus = (state.carUpgrades.engine - 1) * 4.2;
    const accel = baseAccel + engineBonus;
    const drag = 2.6;

    let maxSpeed = 11.0 + (state.carUpgrades.engine - 1) * 3.5;
    if (input.sprint && state.carUpgrades.nitro && state.stamina > 10) {
      maxSpeed *= 1.48;
      state.stamina = Math.max(0, state.stamina - dt * 24);
      if (Math.random() < 0.38) {
        spawnFootstepParticle(car.group.position, true);
      }
    } else {
      state.stamina = Math.min(100, state.stamina + dt * 10);
    }

    const braking = accelInput * car.speed < 0 && Math.abs(car.speed) > 1.5;
    if (braking && !car._braking) audio.brake(Math.min(1, Math.abs(car.speed) / maxSpeed + 0.3));
    car._braking = braking;
    if (accelInput * car.speed < 0 && Math.abs(car.speed) > 4) audio.tyreScreech(Math.abs(car.speed) / maxSpeed);
    else audio.tyreScreech(0);
    car.speed += accelInput * accel * dt;
    car.speed -= Math.sign(car.speed) * drag * dt;
    car.speed = THREE.MathUtils.clamp(car.speed, -maxSpeed * 0.45, maxSpeed);

    if (Math.abs(car.speed) < 0.05) car.speed = 0;

    const moveStep = car.speed * dt;
    const targetX = car.group.position.x + Math.sin(car.angle) * moveStep;
    const targetZ = car.group.position.z + Math.cos(car.angle) * moveStep;

    // Three heading-aligned circles (nose, centre, tail) slide along solids with
    // push-out, so posts and corners deflect the car instead of wedging it.
    const dX = targetX - car.group.position.x, dZ = targetZ - car.group.position.z;
    const hit = carSlide(car, dX, dZ);
    if (hit && Math.abs(car.speed) > 1.5 && clock.elapsedTime - (car.lastImpact || 0) > 0.4) {
      car.lastImpact = clock.elapsedTime;
      audio.impact(Math.abs(car.speed) / maxSpeed);
    }
    audio.setEngine(true, car.speed, maxSpeed, Math.abs(accelInput));
    if (hit) {
      // Lose speed in proportion to how square-on the impact was.
      const want = Math.hypot(dX, dZ), got = hit.moved;
      const ratio = want > 1e-4 ? got / want : 1;
      car.speed *= ratio < 0.3 ? -0.25 : 0.6 + 0.4 * ratio;
    }
    animateCarRig(car, steerInput, dt);

    world.updateCarSolid(car);

    // Bind Chase camera focus to car coordinates
    chase.group.position.copy(car.group.position);
    chase.group.rotation.y = car.angle + Math.PI;
  } else {
    const basisForward = getLookForwardBasis();
    const basisRight = getLookRightBasis();
    move.set(0, 0, 0);
    move.addScaledVector(basisForward, input.forward);
    move.addScaledVector(basisRight, input.strafe);

    const moving = move.lengthSq() > 0.0001;
    if (moving && chase.seated) { chase.seated = false; chase.stopOneShot?.(); }
    if (!moving && chase.seated) {
      state.stamina = Math.min(100, state.stamina + dt * 10);
      state.fear = Math.max(0, state.fear - dt * 2.5);
    }
    if (moving) {
      move.normalize();
      const sprinting = input.sprint && state.stamina > 5;
      const baseSpeed = state.upgrades.sprintBoost ? 6.2 : 4.8;
      const sprintBonus = state.upgrades.sprintBoost ? 3.2 : 2.0;
      const speed = sprinting ? baseSpeed + sprintBonus : baseSpeed;

      const want = speed * dt;
      const res = moveCircle(chase.group.position, move.x * want, move.z * want, CHASE_RADIUS, solidIndex());
      const moveStep = Math.hypot(res.x, res.z);
      // Face the travel direction (input direction if fully blocked) with a quick, smooth turn.
      const fx = moveStep > want * 0.25 ? res.x : move.x, fz = moveStep > want * 0.25 ? res.z : move.z;
      let dyaw = Math.atan2(fx, fz) - chase.group.rotation.y;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      chase.group.rotation.y += dyaw * Math.min(1, dt * 16);
      // Skeletal locomotion clips handle the stride; keep feet on the ground.
      chase.group.position.y = chase.hasAnimations ? 0 : Math.abs(Math.sin(clock.elapsedTime * (sprinting ? 12 : 8.5))) * 0.12 * Math.min(1, moveStep / want);
      // Animation follows the speed actually achieved, so blocked input does not run in place.
      chase.currentSpeed = moveStep / Math.max(dt, 1e-4);
      chase.blockedTime = moveStep < want * 0.2 ? (chase.blockedTime || 0) + dt : 0;

      chase.strideDist = (chase.strideDist || 0) + moveStep;
      const stride = sprinting ? 1.9 : 1.45;
      if (chase.strideDist >= stride) {
        chase.strideDist -= stride;
        audio.footstep(surfaceAt(chase.group.position.x, chase.group.position.z), sprinting);
      }
      if (Math.random() < (sprinting ? 0.45 : 0.22)) {
        spawnFootstepParticle(chase.group.position, sprinting);
      }

      if (sprinting) {
        state.stamina = Math.max(0, state.stamina - dt * 20);
      } else {
        state.stamina = Math.min(100, state.stamina + dt * (state.upgrades.sprintBoost ? 16 : 12));
      }
    } else {
      chase.group.position.y = 0;
      chase.currentSpeed = 0;
      moveCircle(chase.group.position, 0, 0, CHASE_RADIUS, solidIndex()); // pushed out if a car parks into him
      if (input.turn !== 0) {
        chase.group.rotation.y += input.turn * dt * 1.9;
        chase.turning = input.turn > 0 ? "TurnLeft" : "TurnRight";
      } else {
        chase.turning = null;
      }
      state.stamina = Math.min(100, state.stamina + dt * (state.upgrades.sprintBoost ? 18 : 14));
    }
  }
}

// TIMERS & ROUND LIMITS
function updateMissionTimer(dt) {
  if (state.reviewMode || state.ended) return;
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.timeLeft <= 0) failMission("The timer expired.");
}

// ENVIRONMENT LIGHTS & FEAR UPDATES
function updateEnvironmentAndFear(dt) {
  if (state.ended || state.reviewMode) return;

  // 1. Check proximity to sodium lamp posts
  let lampInfluence = 0;
  for (const lamp of world.lamps) {
    const d = Math.hypot(chase.group.position.x - lamp.group.position.x, chase.group.position.z - lamp.group.position.z);
    lampInfluence = Math.max(lampInfluence, 1 - THREE.MathUtils.clamp(d / (state.upgrades.ward ? 9.2 : 7.4), 0, 1));
  }

  // 2. Adjust fear and health in lamp light
  const distToEnemy = noFace ? chase.group.position.distanceTo(noFace.group.position) : 999;
  if (lampInfluence > 0) {
    state.fear = Math.max(0, state.fear - lampInfluence * 10 * dt);
    if (distToEnemy > 8) {
      state.health = Math.min(100, state.health + lampInfluence * 2.5 * dt);
    }
  } else {
    state.fear = Math.min(100, state.fear + dt * 2.8);
  }

  if (distToEnemy < 7.5) {
    state.fear = Math.min(100, state.fear + dt * 15);
  }

  // 3. Loot stashes check
  for (const candy of world.candies) {
    if (candy.collected) continue;

    candy.group.position.y = 0.12 + Math.sin(clock.elapsedTime * 2.3 + candy.phase) * 0.12;
    candy.group.rotation.y += dt * 1.3;
    if (candy.sparkle) {
      candy.sparkle.rotation.y += dt * 4;
      candy.sparkle.rotation.x += dt * 3;
      candy.sparkle.position.y = 0.72 + Math.sin(clock.elapsedTime * 4 + candy.phase) * 0.08;
    }

    const distance = chase.group.position.distanceTo(candy.group.position);
    if (distance < 1.65) {
      candy.collected = true;
      candy.group.visible = false;
      
      const type = candy.type || "sourPumpkin";
      state.inventory[type] = (state.inventory[type] || 0) + 1;
      state.candy = Object.values(state.inventory).reduce((a, b) => a + b, 0);
      
      state.cash += 50;
      state.fear = Math.max(0, state.fear - 8);
      soundPickup();
      
      const friendlyNames = {
        candyCorn: "Candy Corn",
        chocolateSkull: "Chocolate Skull",
        gummyWorm: "Gummy Worm",
        sourPumpkin: "Sour Pumpkin"
      };
      showToast(`+1 ${friendlyNames[type]} Bucket!   +$50`);
      setRadio(`Stash scooped: ${friendlyNames[type]} added to your warlock brewing bag.`);
      refreshHUD();
    }
  }
}

// PROMPT OVERLAYS & STATE CHECKPOINT ACTIONS
function updateInteractionPrompt() {
  if (state.ended || state.reviewMode) {
    if (hud.promptCard) hud.promptCard.classList.remove("show");
    return;
  }

  const { zone, distance } = nearestZone();
  const threshold = zone ? zone.radius + 1.1 : Infinity;
  const keyEl = document.getElementById("promptKey");
  if (!zone || distance > threshold) {
    // Vehicle prompts
    let carNear = null;
    if (!state.driving) {
      for (const car of world.cars) {
        if (car.type === "traffic") continue;
        if (car.group.position.distanceTo(chase.group.position) < 3.2) { carNear = car; break; }
      }
    }
    if (state.driving || carNear) {
      if (keyEl) keyEl.textContent = inputDevice === "gamepad" ? "LB" : "F";
      if (hud.promptText) hud.promptText.textContent = state.driving ? (Math.abs(state.activeCar?.speed || 0) > 2 ? "Slow down to get out" : "Get out of the car") : "Get in the car";
      if (hud.promptCard) hud.promptCard.classList.add("show");
      return;
    }
    if (hud.promptCard) hud.promptCard.classList.remove("show");
    return;
  }
  if (keyEl) keyEl.textContent = inputDevice === "gamepad" ? "X" : "E";

  let text = "Press E to interact.";
  if (zone.type === "safehouse") {
    text = "Press [E] to heal and refill stashes at Safehouse.";
  } else if (zone.type === "candyForge") {
    text = state.upgrades.stickyEggs ? "Press [E] to refill bombs at Candy Forge." : "Press [E] to buy Sticky Candy Bombs for $150.";
  } else if (zone.type === "costume") {
    text = state.mission === "costume" ? "Press [E] to disguise Chase at Costume Crypt." : "Press [E] to change costume fits.";
  } else if (zone.type === "garage") {
    text = state.mission === "garage" && !state.story.keys ? "Press [E] to hotwire the hearse and take its keys." : "Press [E] to tune hijacked cars in the Tuner Shop.";
  } else if (zone.type === "ward") {
    text = state.mission === "ward" ? "Press [E] to take ward sigil." : (state.upgrades.ward ? "Ward active. Stuns last longer." : "Press [E] to buy Ward Sigil for $300.");
  } else if (zone.type === "beacon") {
    text = state.mission === "beacon" ? "Press [E] to light Ritual Beacon." : "Beacon locked.";
  } else if (zone.type === "mutation") {
    text = "Press [E] to throw 1 candy in cauldron and brew mutations.";
  }

  if (hud.promptText) hud.promptText.textContent = text.replace(/^Press \[?E\]? to /, "").replace(/^./, c => c.toUpperCase());
  if (hud.promptCard) hud.promptCard.classList.add("show");
}

function triggerInteraction() {
  if (state.ended || state.reviewMode) return;

  const { zone, distance } = nearestZone();
  const threshold = zone ? zone.radius + 1.1 : Infinity;
  if (!zone || distance > threshold) return;

  interactWithZone(zone);
}

function interactWithZone(zone) {
  if (!zone || state.ended || state.win) return;

  if (zone.type === "safehouse") {
    if (state.mission === "escape") {
      completeMission();
      return;
    }
    state.health = Math.min(100, state.health + 45);
    state.fear = Math.max(0, state.fear - 35);
    state.stamina = 100;
    state.eggs = Math.max(state.eggs, 12);
    showToast("Safehouse reset: refilled and healed.");
    setRadio("Back in the safehouse. Breathe, reload, and get back out there.");
    soundUpgrade();
    return;
  }

  if (zone.type === "candyForge") {
    if (!state.upgrades.stickyEggs) {
      if (state.cash < 150) {
        showToast("Need $150 for Sticky Candy Bombs.");
        return;
      }
      state.cash -= 150;
      state.upgrades.stickyEggs = true;
      state.eggs += 6;
      showToast("Sticky Candy Bombs unlocked.");
      setRadio("Candy Forge special: harder hits, bigger splat.");
      soundUpgrade();
    } else {
      state.eggs = Math.max(state.eggs, 14);
      showToast("Candy bomb stash refilled.");
      soundPickup();
    }
    return;
  }

  if (zone.type === "costume") {
    state.costumeIndex = (state.costumeIndex + 1) % costumeStyles.length;
    applyChaseCostume(chase, state.costumeIndex);
    state.upgrades.costume = state.costumeIndex !== 0;
    state.fear = Math.max(0, state.fear - (state.upgrades.costume ? 12 : 4));
    if (state.mission === "costume") {
      state.mission = "garage";
      showToast(`Disguise on: ${costumeStyles[state.costumeIndex].name}.`);
      setRadio("Costume Crypt is handled. Hearse Garage next. Get the keys before No-Face catches on.");
    } else {
      showToast(`Changed into ${costumeStyles[state.costumeIndex].name}.`);
    }
    soundUpgrade();
    refreshHUD();
    return;
  }

  if (zone.type === "garage") {
    // Steals hearse keys if first mission, then acts as Tuner shop!
    if (state.mission === "garage" && !state.story.keys) {
      state.story.keys = true;
      state.upgrades.sprintBoost = true;
      state.stamina = 100;
      state.mission = "ward";
      showToast("Hearse keys lifted.");
      setRadio("Garage is cracked. Sprint tune is live. Hit Hex Market for the ward sigil.");
      soundUpgrade();
      refreshHUD();
      return;
    }

    if (state.cash < 120) {
      showToast("Need cash for Tuner Shop upgrades!");
      soundFail();
      return;
    }

    if (!state.carUpgrades.nitro) {
      state.cash -= 120;
      state.carUpgrades.nitro = true;
      showToast("ðŸš— Tuner Shop: Nitrous Boost installed! (Hold Shift in car)");
      soundUpgrade();
    } else if (state.carUpgrades.engine < 3) {
      if (state.cash < 180) {
        showToast("Need $180 for Stage Engine tuning!");
        return;
      }
      state.cash -= 180;
      state.carUpgrades.engine++;
      showToast(`ðŸš— Tuner Shop: Engine Stage ${state.carUpgrades.engine} tuned!`);
      soundUpgrade();
    } else if (state.carUpgrades.underglow === "none") {
      state.cash -= 120;
      state.carUpgrades.underglow = "green";
      world.cars.forEach(car => {
        car.underglow.color.setHex(0x55ff00);
        car.underglow.intensity = 3.8;
      });
      showToast("ðŸš— Tuner Shop: Neon Underglow activated!");
      soundUpgrade();
    } else {
      showToast("All vehicle upgrades fully unlocked!");
      soundPickup();
    }
    refreshHUD();
    return;
  }

  if (zone.type === "ward") {
    if (state.mission === "ward" && !state.story.ward) {
      state.story.ward = true;
      state.upgrades.ward = true;
      state.mission = "beacon";
      showToast("Warm sigil secured.");
      setRadio("Hex Market is done. Now light the beacon and pray Chase can outrun what wakes up.");
      soundUpgrade();
      refreshHUD();
      return;
    }
    if (state.upgrades.ward) {
      showToast("Ward Sigil already active.");
      return;
    }
    if (state.cash < 300) {
      showToast("Need $300 for the Ward Sigil.");
      return;
    }
    state.cash -= 300;
    state.upgrades.ward = true;
    showToast("Ward Sigil bound.");
    setRadio("Hex Market says the next stun should hit a lot meaner.");
    soundUpgrade();
    return;
  }

  if (zone.type === "beacon") {
    if (state.mission !== "beacon") {
      showToast("Get the disguise, hearse keys, and ward sigil first.");
      return;
    }
    state.story.beacon = true;
    state.mission = "escape";
    showToast("Beacon lit. Run home.");
    setRadio("The beacon is hot. Safehouse now. Do not get greedy.");
    soundUpgrade();
    refreshHUD();
    return;
  }

  if (zone.type === "mutation") {
    openCauldronMenu();
  }
}

function nearestZone() {
  let best = null;
  let bestDistance = Infinity;
  for (const zone of world.zones) {
    const distance = chase.group.position.distanceTo(zone.ring.position);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = zone;
    }
  }
  return { zone: best, distance: bestDistance };
}

// NO-FACE AI LOOP
function updateNoFaceAI(dt) {
  if (state.ended || state.reviewMode || !noFace) return;

  const target = chase.group.position.clone();
  const toPlayer = target.sub(noFace.group.position);
  const distance = Math.hypot(toPlayer.x, toPlayer.z);

  if (state.noFaceStunTimer > 0) {
    state.noFaceStunTimer -= dt;
    state.pursuit = state.noFaceRecoil ? "close" : "stunned";
    if (state.noFaceStunTimer <= 0) state.noFaceRecoil = false;
    moveCircle(noFace.group.position, enemyVelocity.x * dt, enemyVelocity.z * dt, NOFACE_RADIUS, solidIndex());
    enemyVelocity.multiplyScalar(Math.exp(-5 * dt));
    
    // Shake stunned model
    noFace.group.position.x += (Math.random() - 0.5) * 0.05;
    noFace.group.position.z += (Math.random() - 0.5) * 0.05;
    return;
  }

  // Calculate speed based on player fear
  const stalkSpeed = 2.5 + smoothstep(10, 80, state.fear) * 1.4 + (state.mission === "escape" ? 0.55 : 0);
  
  // Slow down when player is under lamp light
  let lampInfluence = 0;
  for (const lamp of world.lamps) {
    const d = Math.hypot(chase.group.position.x - lamp.group.position.x, chase.group.position.z - lamp.group.position.z);
    lampInfluence = Math.max(lampInfluence, 1 - THREE.MathUtils.clamp(d / (state.upgrades.ward ? 9.2 : 7.4), 0, 1));
  }
  const slow = 1 - lampInfluence * 0.18;

  // Escape opportunity: inside the Safehouse, or far enough away and out of sight, No-Face loses the trail.
  const p = noFace.group.position, cp = chase.group.position;
  const safeZone = world.zones.find(z => z.type === "safehouse");
  const inSafehouse = safeZone && Math.hypot(cp.x - safeZone.ring.position.x, cp.z - safeZone.ring.position.z) < safeZone.radius + 1.5;
  const sees = navGrid().lineFree(p.x, p.z, cp.x, cp.z);
  // Breaking line of sight at range lets Chase shake him off for a while; he picks the scent up again later.
  if (!sees && distance > 22 && state.nfLastSeen) state.noFaceLostTimer = (state.noFaceLostTimer || 0) + dt; else if (sees && distance < 30) state.noFaceLostTimer = 0;
  if (state.noFaceLostTimer > 14) { state.noFaceLostTimer = 0; state.nfLastSeen = null; }
  state.pursuit = inSafehouse ? "safe" : state.noFaceLostTimer > 4 ? "lost" : distance < 9 ? "close" : sees ? "hunting" : "searching";
  if (distance > 1.1) {
    state.nfRepath = (state.nfRepath || 0) - dt;
    let tx = cp.x, tz = cp.z;
    if (inSafehouse) {
      // Wander back toward his last search point instead of homing in.
      tx = state.nfLastSeen?.[0] ?? p.x; tz = state.nfLastSeen?.[1] ?? p.z;
    } else if (sees) {
      state.nfLastSeen = [cp.x, cp.z]; state.nfPath = null;
    } else {
      if (!state.nfPath || state.nfRepath <= 0) { state.nfPath = navGrid().path(p.x, p.z, cp.x, cp.z); state.nfRepath = 0.5; }
      const path = state.nfPath;
      while (path && path.length > 1 && Math.hypot(path[0][0] - p.x, path[0][1] - p.z) < 0.7) path.shift();
      if (path && path.length) { tx = path[0][0]; tz = path[0][1]; }
    }
    const dx = tx - p.x, dz = tz - p.z, dl = Math.hypot(dx, dz);
    if (dl > 0.3) {
      const sp = stalkSpeed * slow * (state.pursuit === "lost" || inSafehouse ? 0.45 : 1) * dt;
      const r = moveCircle(p, dx / dl * sp, dz / dl * sp, NOFACE_RADIUS, solidIndex());
      if (Math.hypot(r.x, r.z) < sp * 0.15) state.nfRepath = 0; // stuck: replan right away
      noFace.group.rotation.y = Math.atan2(dx, dz);
    }
    const moveVec = new THREE.Vector3(dx, 0, dz);
    noFace.group.position.y = Math.abs(Math.sin(clock.elapsedTime * 6.5)) * 0.08;
  }

  // A moving car protects Chase; ramming No-Face at speed stuns him.
  const carSpeed = state.driving && state.activeCar ? Math.abs(state.activeCar.speed) : 0;
  if (carSpeed > 5 && distance < 2.4 && !state.ended) {
    state.noFaceStunTimer = 2.5; state.noFaceRecoil = false;
    state.activeCar.speed *= 0.45;
    { const k = new THREE.Vector3(-toPlayer.x, 0, -toPlayer.z).normalize(); moveCircle(noFace.group.position, k.x * 3, k.z * 3, NOFACE_RADIUS, solidIndex()); }
    audio.impact(0.8); soundHit();
    showToast("Rammed No-Face!");
    return;
  }
  // Hit registry
  if (distance < 1.65 && carSpeed < 2 && !inSafehouse && clock.elapsedTime - state.lastDamageTime > 2.2 && !state.ended) {
    state.lastDamageTime = clock.elapsedTime;
    // Panic (max fear) makes hits hurt more instead of ending the run outright.
    const panicked = state.fear >= 100;
    state.health = Math.max(0, state.health - (panicked ? 17 : 12));
    // Knock No-Face back after a swipe so one contact cannot chain into a death.
    // Recoil: he staggers back for a moment, giving Chase a window to run.
    { const k = new THREE.Vector3(-toPlayer.x, 0, -toPlayer.z).normalize(); enemyVelocity.set(k.x * 6, 0, k.z * 6); state.noFaceStunTimer = Math.max(state.noFaceStunTimer, 1.0); state.noFaceRecoil = true; }
    const fearGain = state.costumeIndex !== 0 ? 8 : 14;
    state.fear = Math.min(100, state.fear + fearGain);
    state.screamerTimer = 0.85; // Screamer glitch overlay!
    showToast("No-Face got a swipe in.");
    audio.enemyHit();
    soundFail();
    refreshHUD();

    if (panicked) showToast("Chase is panicking. Get under a streetlamp!");
    if (state.health <= 0) {
      failMission("No-Face caught up to Chase.");
    }
  }
}

// RENDER & ENVIRONMENT LOOP
function triggerLightning() {
  if (hud.flash) hud.flash.style.background = settings.reduceFlashes ? "rgba(198, 227, 255, 0.12)" : "rgba(198, 227, 255, 0.55)";
  scene.background.set(0x3e4f6d);
  scene.fog.color.set(0x313f57);
  soundThunder();
  setRadio("Pumpkin FM weather alert: lightning strike. Street power grid is unstable!");

  // Slasher Teleport AI
  if (noFace && !state.ended && Math.random() < 0.62) {
    // Fair ambush: only reappear at a tree 18-40 m away, never on top of Chase.
    const cp = chase.group.position;
    const fair = world.trees.filter(t => { const d = Math.hypot(t.position.x - cp.x, t.position.z - cp.z); return d > 18 && d < 40; });
    const randomTree = fair[Math.floor(Math.random() * fair.length)];
    if (randomTree) {
      noFace.group.position.copy(randomTree.position).add(new THREE.Vector3(
        (Math.random() - 0.5) * 2.2,
        0,
        (Math.random() - 0.5) * 2.2
      ));
      noFace.group.position.y = 0;
      moveCircle(noFace.group.position, 0, 0, NOFACE_RADIUS, solidIndex());
      state.nfPath = null; state.nfRepath = 0;
      showToast("No-Face vanished in the lightning flash!");
    }
  }

  // Instantly blackout sodium lights
  for (const lamp of world.lamps) {
    lamp.light.intensity = 0;
  }

  setTimeout(() => {
    if (hud.flash) hud.flash.style.background = "rgba(198, 227, 255, 0)";
    scene.background.set(0x111a2b);
    scene.fog.color.set(0x1b2538);
    
    // Flickering reboot lamps
    let count = 0;
    const interval = setInterval(() => {
      for (const lamp of world.lamps) {
        lamp.light.intensity = Math.random() > 0.35 ? 1.85 : 0;
      }
      count++;
      if (count > 6) {
        clearInterval(interval);
        for (const lamp of world.lamps) {
          lamp.light.intensity = 1.85;
        }
      }
    }, 60);
  }, 140);
}

function updateTargetArrow() {
  const zone = currentMissionZone();
  if (!zone) {
    targetArrow.visible = false;
    return;
  }
  targetArrow.visible = true;
  targetArrow.position.copy(chase.group.position);
  const dx = zone.ring.position.x - chase.group.position.x;
  const dz = zone.ring.position.z - chase.group.position.z;
  targetArrow.rotation.y = Math.atan2(dx, dz);
  arrowRing.rotation.z += 0.03;
  targetArrow.position.y = Math.sin(clock.elapsedTime * 3) * 0.08;
}

// Segment vs. world solid AABBs (XZ slabs, height-limited). Returns the
// fraction along focus->target of the first obstruction, or 1 if clear.
function cameraObstructionT(from, to) {
  const pad = 0.3;
  let best = 1;
  const dx = to.x - from.x, dz = to.z - from.z;
  for (const s of world.solids) {
    if (s.minX === undefined) continue;
    if (s.carOnly) continue;
    const top = s.maxY ?? 6;
    const minX = s.minX - pad, maxX = s.maxX + pad, minZ = s.minZ - pad, maxZ = s.maxZ + pad;
    if (from.x > minX && from.x < maxX && from.z > minZ && from.z < maxZ) continue; // focus inside (e.g. indoors)
    let t0 = 0, t1 = 1;
    for (const [o, d, lo, hi] of [[from.x, dx, minX, maxX], [from.z, dz, minZ, maxZ]]) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { t0 = 2; break; } continue; }
      let ta = (lo - o) / d, tb = (hi - o) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) { t0 = 2; break; }
    }
    if (t0 < best) {
      const yAt = from.y + (to.y - from.y) * t0;
      if (yAt < top) best = t0;
    }
  }
  return best;
}

// ---- Route guidance: A* route to the current objective, ground breadcrumbs, HUD arrow and minimap.
const guideCrumbs = [];
const guideBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 0.6, 40, 16, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
);
guideBeam.position.y = 20; guideBeam.renderOrder = 2; scene.add(guideBeam);
{
  const g = new THREE.CircleGeometry(0.16, 14); g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: 0xffa83a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 18; i++) { const c = new THREE.Mesh(g, m); c.visible = false; c.renderOrder = 2; scene.add(c); guideCrumbs.push(c); }
}
const guideEl = { arrow: document.getElementById("guideArrow"), dist: document.getElementById("guideDist"), pursuit: document.getElementById("pursuitState") };
function updateGuidance(dt) {
  const zone = currentMissionZone();
  const cp = state.driving && state.activeCar ? state.activeCar.group.position : chase.group.position;
  state.guideTimer = (state.guideTimer || 0) - dt;
  if (!zone || state.ended || state.reviewMode) { state.guidePath = null; }
  else if (state.guideTimer <= 0) {
    state.guideTimer = 0.4;
    state.guidePath = state.driving && state.activeCar
      ? vehiclePath(state.activeCar, zone)
      : navGrid().path(cp.x, cp.z, zone.ring.position.x, zone.ring.position.z);
  }
  guideBeam.visible = !!zone && !state.ended;
  if (zone) { guideBeam.position.x = zone.ring.position.x; guideBeam.position.z = zone.ring.position.z; guideBeam.material.opacity = 0.12 + Math.sin(clock.elapsedTime * 2.5) * 0.05; }
  // Breadcrumbs every 1.8 m along the route
  const path = state.guidePath; let k = 0;
  if (path && settings.showGuide !== false) {
    let px = cp.x, pz = cp.z, carry = 1.2;
    for (const [qx, qz] of path) {
      const L = Math.hypot(qx - px, qz - pz); let d = carry;
      while (d < L && k < guideCrumbs.length) {
        const c = guideCrumbs[k]; c.visible = true;
        c.position.set(px + (qx - px) * d / L, 0.06, pz + (qz - pz) * d / L);
        c.scale.setScalar(1 + 0.25 * Math.sin(clock.elapsedTime * 5 - k * 0.6));
        k++; d += state.driving ? 3.2 : 1.8;
      }
      carry = d - L; px = qx; pz = qz;
      if (k >= guideCrumbs.length) break;
    }
  }
  for (; k < guideCrumbs.length; k++) guideCrumbs[k].visible = false;
  // HUD direction arrow relative to the camera
  if (guideEl.arrow) {
    const next = path && path.length ? path[0] : zone ? [zone.ring.position.x, zone.ring.position.z] : null;
    guideEl.arrow.parentElement.classList.toggle("hidden", !next);
    if (next) {
      const fx = -Math.sin(input.yaw), fz = -Math.cos(input.yaw), rx = Math.cos(input.yaw), rz = -Math.sin(input.yaw);
      const dx = next[0] - cp.x, dz = next[1] - cp.z;
      const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
      guideEl.arrow.style.transform = "rotate(" + ang.toFixed(3) + "rad)";
      let total = 0, ax = cp.x, az = cp.z;
      for (const [qx, qz] of (path || [[zone.ring.position.x, zone.ring.position.z]])) { total += Math.hypot(qx - ax, qz - az); ax = qx; az = qz; }
      if (guideEl.dist) guideEl.dist.textContent = Math.round(total) + " m";
    }
  }
  if (guideEl.pursuit) {
    const label = { safe: "Safe", lost: "Lost him", close: "Close!", hunting: "Hunted", searching: "Searching" }[state.pursuit || "hunting"];
    const stunned = state.noFaceStunTimer > 0 && !state.noFaceRecoil;
    guideEl.pursuit.textContent = stunned ? "Stunned" : label;
    guideEl.pursuit.dataset.level = stunned ? "stun" : (state.pursuit || "hunting");
  }
}

function drawMinimap() {
  const canvasEl = document.getElementById("minimapCanvas");
  if (!canvasEl) return;
  const ctx = canvasEl.getContext("2d");
  const w = canvasEl.width, h = canvasEl.height, R = w / 2;
  const cp = state.driving && state.activeCar ? state.activeCar.group.position : chase.group.position;
  const scale = R / 34; // ~34 m radius
  const fx = -Math.sin(input.yaw), fz = -Math.cos(input.yaw), rx = Math.cos(input.yaw), rz = -Math.sin(input.yaw);
  const P = (x, z) => { const dx = x - cp.x, dz = z - cp.z; return [R + (dx * rx + dz * rz) * scale, R - (dx * fx + dz * fz) * scale]; };
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "rgba(22, 30, 24, 0.92)"; ctx.fillRect(0, 0, w, h);
  // Roads
  ctx.strokeStyle = "rgba(120, 124, 132, 0.85)"; ctx.lineCap = "butt";
  for (const [x, z, sx, sz, rot] of (world.roadLayout || [])) {
    const xl = sx >= sz, L = Math.max(sx, sz), W = Math.min(sx, sz), r = rot || 0;
    const lx = xl ? L / 2 : 0, lz = xl ? 0 : L / 2;
    const ex = lx * Math.cos(r) + lz * Math.sin(r), ez = -lx * Math.sin(r) + lz * Math.cos(r);
    const [ax, ay] = P(x - ex, z - ez), [bx, by] = P(x + ex, z + ez);
    ctx.lineWidth = W * scale; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // Buildings and obstacles (static footprints)
  ctx.fillStyle = "rgba(205, 190, 165, 0.78)";
  for (const so of world.solids) {
    if (so.car || so.minX === undefined || (so.maxY ?? 9) < 1.2) continue;
    if (Math.abs((so.minX + so.maxX) / 2 - cp.x) > 50 || Math.abs((so.minZ + so.maxZ) / 2 - cp.z) > 50) continue;
    const c = [P(so.minX, so.minZ), P(so.maxX, so.minZ), P(so.maxX, so.maxZ), P(so.minX, so.maxZ)];
    ctx.beginPath(); ctx.moveTo(...c[0]); for (let i = 1; i < 4; i++) ctx.lineTo(...c[i]); ctx.closePath(); ctx.fill();
  }
  // Route
  if (state.guidePath && state.guidePath.length) {
    ctx.strokeStyle = "#ffae3b"; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(...P(cp.x, cp.z)); for (const [x, z] of state.guidePath) ctx.lineTo(...P(x, z)); ctx.stroke(); ctx.setLineDash([]);
  }
  // Parked cars
  ctx.fillStyle = "#6fb6ff";
  for (const car of world.cars) { if (car === state.activeCar) continue; const [x, y] = P(car.group.position.x, car.group.position.z); ctx.fillRect(x - 2.5, y - 2.5, 5, 5); }
  // No-Face
  if (noFace && !state.ended) {
    const [x, y] = P(noFace.group.position.x, noFace.group.position.z);
    ctx.fillStyle = "#ff3434"; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Objective marker (clamped to the rim when off-map)
  const zone = currentMissionZone();
  if (zone) {
    let [x, y] = P(zone.ring.position.x, zone.ring.position.z);
    const d = Math.hypot(x - R, y - R);
    if (d > R - 9) { x = R + (x - R) * (R - 9) / d; y = R + (y - R) * (R - 9) / d; }
    ctx.fillStyle = "#ffcf3b"; ctx.strokeStyle = "#1a1206"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // Player arrow (map is camera-up; arrow shows facing)
  const yawRel = (state.driving && state.activeCar ? state.activeCar.angle : chase.group.rotation.y);
  const hx = Math.sin(yawRel), hz = Math.cos(yawRel);
  const sx = hx * rx + hz * rz, sy = -(hx * fx + hz * fz);
  ctx.save(); ctx.translate(R, R); ctx.rotate(Math.atan2(sx, -sy));
  ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#0b0b0b"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.stroke();
}

function carSlide(car, dX, dZ) {
  const idx = solidIndex(), R = 1.0, p = car.group.position;
  const fx = Math.sin(car.angle), fz = Math.cos(car.angle);
  const len = Math.hypot(dX, dZ), steps = Math.max(1, Math.ceil(len / 0.3));
  const x0 = p.x, z0 = p.z; let any = false; const tmp = [];
  for (let i = 0; i <= steps; i++) {
    if (i > 0) { p.x += dX / steps; p.z += dZ / steps; }
    for (let iter = 0; iter < 3; iter++) {
      let px = 0, pz = 0, n = 0;
      for (const off of [1.3, 0, -1.3]) {
        const sx = p.x + fx * off, sz = p.z + fz * off;
        for (const so of idx.query(sx, sz, R + 0.5, tmp)) {
          if (so.car === car || so.walkable || (so.maxY ?? 99) < 0.25) continue;
          const cx = Math.max(so.minX, Math.min(sx, so.maxX)), cz = Math.max(so.minZ, Math.min(sz, so.maxZ));
          let ex = sx - cx, ez = sz - cz; const d2 = ex * ex + ez * ez;
          if (d2 >= R * R) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-5) { // centre inside the box: push out along the shallowest axis
            const l = sx - so.minX, r = so.maxX - sx, t = sz - so.minZ, btm = so.maxZ - sz, m = Math.min(l, r, t, btm);
            ex = m === l ? -1 : m === r ? 1 : 0; ez = m === t ? -1 : m === btm ? 1 : 0; d = 0;
            px += ex * (m + R); pz += ez * (m + R);
          } else { px += ex / d * (R - d); pz += ez / d * (R - d); }
          n++;
        }
      }
      if (!n) break;
      any = true; p.x += px; p.z += pz;
    }
  }
  p.x = THREE.MathUtils.clamp(p.x, -48, 48); p.z = THREE.MathUtils.clamp(p.z, -48, 48);
  return any ? { moved: Math.hypot(p.x - x0, p.z - z0) } : null;
}

function updateCamera(dt) {
  const t = clock.elapsedTime;
  const driving = state.driving && state.activeCar;
  if (!cam.init) { cam.init = true; cam.cur = settings.camDistance; }
  if (state.reviewMode) {
    const focus = chase.group.position.clone().add(new THREE.Vector3(0, 1.98, 0));
    camera.position.lerp(focus.clone().add(new THREE.Vector3(Math.sin(input.yaw) * 4.7, Math.sin(input.pitch) * 1.8, Math.cos(input.yaw) * 4.7)), 1 - Math.exp(-6 * dt));
    camera.lookAt(focus);
    return;
  }
  const idle = t - cam.lastInput > (driving ? 1.2 : 2.2);
  let focus, dist, wantPitch = null;
  if (driving) {
    const car = state.activeCar;
    // Driving camera trails the heading with a little look-ahead.
    const fwd = new THREE.Vector3(Math.sin(car.angle), 0, Math.cos(car.angle));
    focus = car.group.position.clone().add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(fwd, THREE.MathUtils.clamp(car.speed * 0.12, -1, 2.5));
    dist = 7.2 + Math.min(2, Math.abs(car.speed) * 0.08);
    if (idle) {
      const behind = car.angle + Math.PI * (car.speed < -1 ? 0 : 1);
      let d = behind - input.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      input.yaw += d * (1 - Math.exp(-3.2 * dt));
      wantPitch = 0.24;
    }
  } else {
    // Over-the-shoulder: focus sits slightly right of Chase's head.
    const right = new THREE.Vector3(Math.cos(input.yaw), 0, -Math.sin(input.yaw));
    focus = chase.group.position.clone().add(new THREE.Vector3(0, 1.62, 0)).addScaledVector(right, -0.42);
    dist = settings.camDistance;
    if (idle && (chase.currentSpeed || 0) > 1.2) {
      const behind = chase.group.rotation.y + Math.PI;
      let d = behind - input.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < 2.6) input.yaw += d * (1 - Math.exp(-1.1 * dt)); // don't spin round when he runs at the camera
      wantPitch = 0.2;
    }
  }
  if (wantPitch !== null) input.pitch += (wantPitch - input.pitch) * (1 - Math.exp(-1.5 * dt));
  const dir = new THREE.Vector3(Math.sin(input.yaw) * Math.cos(input.pitch), Math.sin(input.pitch) + 0.12, Math.cos(input.yaw) * Math.cos(input.pitch)).normalize();
  // Collision: segment from focus to ideal camera against tall solids.
  const ideal = focus.clone().addScaledVector(dir, dist);
  const hitT = Math.min(segmentHit(focus.x, focus.y, focus.z, ideal.x, ideal.y, ideal.z, solidIndex(), 0.3), cameraObstructionT(focus, ideal));
  const target = Math.max(1.1, dist * hitT - 0.15);
  // Snap in fast when obstructed; ease back out slowly so it never sweeps across the scene.
  cam.cur += (target - cam.cur) * (1 - Math.exp((target < cam.cur ? -22 : -2.2) * dt));
  const pos = focus.clone().addScaledVector(dir, cam.cur);
  if (cam.cur < 1.8) pos.y += (1.8 - cam.cur) * 0.55; // lift over his head when very close
  pos.y = Math.max(pos.y, 0.45);
  const shake = (!settings.reduceFlashes && !state.ended && state.fear > 65) ? (state.fear / 100) * 0.08 : 0;
  pos.x += (Math.random() - 0.5) * shake; pos.y += (Math.random() - 0.5) * shake;
  camera.position.lerp(pos, 1 - Math.exp(-20 * dt));
  lookTarget.copy(focus);
  camera.lookAt(lookTarget);
}

function resetCamera() {
  input.yaw = chase.group.rotation.y + Math.PI; input.pitch = 0.2;
  cam.cur = settings.camDistance; cam.lastInput = -10;
  const focus = chase.group.position.clone().add(new THREE.Vector3(0, 1.62, 0));
  camera.position.copy(focus).add(new THREE.Vector3(Math.sin(input.yaw), 0.3, Math.cos(input.yaw)).multiplyScalar(settings.camDistance));
}

function tick() {
  requestAnimationFrame(tick);
  // Real elapsed time drives timers so low-FPS devices don't run the clock in
  // slow motion; simulation steps stay clamped for stable movement/collision.
  const realDt = Math.min(clock.getDelta(), 0.25);
  const dt = Math.min(realDt, 0.033);
  pollGamepad(realDt);
  updateRenderBudget(realDt);
  if (state.menu) {
    // Menus freeze the simulation; keep rendering the live scene behind them.
    updateCamera(Math.min(realDt, 0.033) * 0.3);
    composer.render();
    return;
  }
  autosaveTick(realDt);
  updateGameAudio(realDt);
  chase.updateAnimation?.(dt, { speed: state.driving ? 0 : (chase.currentSpeed || 0), driving: !!state.driving, turning: chase.turning });

  // Cauldron smoke particle spawning
  if (world.cauldronPos && Math.random() < 0.28) {
    const geom = new THREE.SphereGeometry(0.08 + Math.random() * 0.12, 6, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() > 0.55 ? 0x76ff03 : 0xaa00ff,
      transparent: true,
      opacity: 0.62
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(world.cauldronPos);
    mesh.position.x += (Math.random() - 0.5) * 0.4;
    mesh.position.z += (Math.random() - 0.5) * 0.4;
    scene.add(mesh);

    activeParticles.push({
      mesh,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 0.35, 1.1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.35),
      life: 0.75 + Math.random() * 0.45
    });
  }

  // Core clocks
  if (state.toastTimer > 0) {
    state.toastTimer -= realDt;
    if (state.toastTimer <= 0) hideToast();
  }

  if (state.radioTimer > 0) {
    state.radioTimer -= dt;
    if (state.radioTimer <= 0 && !state.ended) {
      setRadio("Keep your eyes on the glow beams. That is where the real route is.");
    }
  }

  updateMissionTimer(realDt);
  applyMovement(dt);
  updateNoFaceAI(dt);
  updateEnvironmentAndFear(dt);
  updatePhysics(dt);
  updateRain(dt);
  updateInteractionPrompt();
  updateTargetArrow();

  // Spin active zones
  for (const zone of world.zones) {
    zone.ring.rotation.z += dt * 0.2;
    zone.beam.material.opacity = 0.13 + Math.sin(clock.elapsedTime * 2 + zone.radius) * 0.05;
    zone.sign.lookAt(camera.position);
  }

  for (const sign of world.signs) {
    sign.lookAt(camera.position);
  }

  // Animate wind leaves
  for (const leaf of world.leaves) {
    leaf.mesh.position.x += leaf.speedX * dt;
    leaf.mesh.position.y += leaf.speedY * dt;
    leaf.mesh.rotation.x += leaf.spinSpeed * dt;
    leaf.mesh.rotation.y += leaf.spinSpeed * 0.5 * dt;

    if (leaf.mesh.position.y < 0.02 || leaf.mesh.position.x < -48) {
      leaf.mesh.position.x = 48 + (Math.random() - 0.5) * 10;
      leaf.mesh.position.y = 2.5 + Math.random() * 3;
      leaf.mesh.position.z = (Math.random() - 0.5) * 90;
    }
  }

  // Animate ghosts
  for (const ghost of world.ghosts) {
    ghost.group.position.x = ghost.baseX + Math.sin(clock.elapsedTime * 0.7 + ghost.phase) * 1.6;
    ghost.group.position.y = 2.2 + Math.sin(clock.elapsedTime * 1.3 + ghost.phase) * 0.45;
    ghost.group.position.z = ghost.baseZ + Math.cos(clock.elapsedTime * 0.5 + ghost.phase) * 1.2;
    ghost.group.rotation.y += dt * 0.5;

    if (ghost.armL && ghost.armR) {
      ghost.armL.rotation.x = Math.PI / 3 + Math.sin(clock.elapsedTime * 2.8 + ghost.phase) * 0.15;
      ghost.armR.rotation.x = Math.PI / 3 + Math.cos(clock.elapsedTime * 2.8 + ghost.phase) * 0.15;
    }
  }

  // Animate kids
  for (const kid of world.kids) {
    kid.group.position.x = kid.baseX + Math.sin(clock.elapsedTime * 0.9 + kid.phase) * 1.2;
    kid.group.position.z = kid.baseZ + Math.cos(clock.elapsedTime * 0.7 + kid.phase) * 1.2;
    kid.group.rotation.y = Math.sin(clock.elapsedTime * 1.1 + kid.phase) * 0.6;
    kid.group.position.y = Math.abs(Math.sin(clock.elapsedTime * 2.1 + kid.phase)) * 0.08;
  }

  // Flickering street lights
  for (const lamp of world.lamps) {
    // Only flicker randomly if lightning is not actively controlling it
    if (state.lightningTimer > 0.3) {
      lamp.light.intensity = 1.85 + Math.sin(clock.elapsedTime * 6 + lamp.phase) * 0.24 + Math.random() * 0.08;
    }
  }

  // Weather lightning loop
  state.lightningTimer -= dt;
  if (state.lightningTimer <= 0) {
    triggerLightning();
    state.lightningTimer = 9.0 + Math.random() * 10;
  }

  // Update Gummy Mines
  for (let i = activeMines.length - 1; i >= 0; i--) {
    const mine = activeMines[i];
    mine.life -= dt;
    
    const distToNoFace = noFace ? mine.position.distanceTo(noFace.group.position) : 999;
    if (distToNoFace < 1.35) {
      state.noFaceStunTimer = 4.0; state.noFaceRecoil = false;
      enemyVelocity.set(0, 0, 0);
      showToast("ðŸ”® Cauldron Gummy Web trapped No-Face!");
      soundHit();
      
      // Spawn pink splash particles
      for (let p = 0; p < 18; p++) {
        const pGeom = new THREE.SphereGeometry(0.08, 6, 6);
        const pMat = new THREE.MeshBasicMaterial({ color: 0xff33aa, transparent: true, opacity: 0.8 });
        const pMesh = new THREE.Mesh(pGeom, pMat);
        pMesh.position.copy(mine.position);
        scene.add(pMesh);
        activeParticles.push({
          mesh: pMesh,
          velocity: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3 + 1, (Math.random() - 0.5) * 4),
          life: 0.6
        });
      }

      scene.remove(mine.mesh);
      activeMines.splice(i, 1);
      continue;
    }

    if (mine.life <= 0) {
      scene.remove(mine.mesh);
      activeMines.splice(i, 1);
    }
  }

  // Move traffic along the real street lanes (right-hand traffic through the
  // central intersection), yielding to Chase and other vehicles.
  world.cars.forEach(car => {
    if (car.type !== "traffic") return;
    if (!car.route) {
      car.route = [[3,-44],[3,-3],[44,-3],[44,3],[3,3],[3,44],[-3,44],[-3,3],[-44,3],[-44,-3],[-3,-3],[-3,-44]];
      car.wp = 1;
      car.group.position.set(3, 0, -30);
      car.cruise = 0;
    }
    const p = car.group.position;
    const [tx, tz] = car.route[car.wp];
    const dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
    if (dist < 0.8) { car.wp = (car.wp + 1) % car.route.length; return; }
    const heading = Math.atan2(dx, dz);
    // Smoothly turn toward the next waypoint.
    let diff = heading - car.angle; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    car.angle += THREE.MathUtils.clamp(diff, -2.4 * dt, 2.4 * dt);
    car.group.rotation.y = car.angle;
    // Yield: brake if Chase or another vehicle is ahead in the lane.
    const fx = Math.sin(car.angle), fz = Math.cos(car.angle);
    const ahead = (ox, oz, range) => { const rx = ox - p.x, rz = oz - p.z; const along = rx * fx + rz * fz; return along > 0 && along < range && Math.abs(rx * fz - rz * fx) < 2.2; };
    let target = Math.abs(diff) > 0.6 ? 4 : 8.5;
    if (!state.driving && ahead(chase.group.position.x, chase.group.position.z, 7)) target = 0;
    for (const other of world.cars) if (other !== car && ahead(other.group.position.x, other.group.position.z, 6)) target = 0;
    car.cruise += THREE.MathUtils.clamp(target - car.cruise, -14 * dt, 5 * dt);
    p.x += fx * car.cruise * dt;
    p.z += fz * car.cruise * dt;
    car.speed = car.cruise;
    world.updateCarSolid(car);
    animateCarRig(car, THREE.MathUtils.clamp(-diff * 2, -1, 1), dt);
  });

  // Kid Rescue Logic
  world.kids.forEach(kid => {
    const distToNoFace = noFace ? kid.group.position.distanceTo(noFace.group.position) : 999;
    if (distToNoFace < 5.2 && !kid.rescued && !state.ended) {
      // Kid is in danger! Panics and runs away
      kid.group.position.x += (kid.group.position.x - noFace.group.position.x) * 1.5 * dt;
      kid.group.position.z += (kid.group.position.z - noFace.group.position.z) * 1.5 * dt;
      kid.group.position.y = 0.4 + Math.abs(Math.sin(clock.elapsedTime * 15)) * 0.2;
      
      // If player stuns No-Face, the kid gets saved!
      if (state.noFaceStunTimer > 1.5) {
        kid.rescued = true;
        state.cash += 100;
        showToast("Saved a child from No-Face! +$100 Cash Reward!");
        soundUpgrade();
        kid.group.visible = false;
      }
    }
  });

  // Update Glitch Shader values
  glitchPass.uniforms.time.value += dt;
  if (state.screamerTimer > 0) {
    state.screamerTimer -= dt;
    glitchPass.uniforms.amount.value = state.screamerTimer * 2.5;
  } else {
    glitchPass.uniforms.amount.value = 0.0;
  }

  updateGuidance(dt);
  drawMinimap();

  updateCamera(dt);
  refreshHUD();
  composer.render();
}

// EVENT LISTENERS WITH ROBUST EVENT PREVENT PREVENTIONS
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener("keydown", (event) => {
  setInputDevice("keyboard");
  if (event.code === "Escape" || event.code === "KeyP") {
    event.preventDefault();
    if (state.menu === "pause") closeMenus(); else if (!state.menu) openPause();
    else if (state.menuStack?.length) menuBack();
    return;
  }
  if (state.menu) return;
  ensureAudio();
  startSpookyMusic();
  
  const key = event.key ? event.key.toLowerCase() : "";
  const code = event.code;

  if (code === "ArrowUp" || key === "arrowup" || key === "up" || code === "KeyW" || key === "w") {
    event.preventDefault();
    input.forward = 1;
    input.keyboardWPressed = true;
  }
  if (code === "ArrowDown" || key === "arrowdown" || key === "down" || code === "KeyS" || key === "s") {
    event.preventDefault();
    input.forward = -1;
  }
  if (code === "ArrowLeft" || key === "arrowleft" || key === "left" || code === "KeyA" || key === "a") {
    event.preventDefault();
    input.strafe = -1;
  }
  if (code === "ArrowRight" || key === "arrowright" || key === "right" || code === "KeyD" || key === "d") {
    event.preventDefault();
    input.strafe = 1;
  }
  if (code === "KeyQ" || key === "q") {
    event.preventDefault();
    cycleWeapon();
  }
  if (code === "Tab") {
    event.preventDefault();
    document.getElementById("hudDetails")?.classList.toggle("hidden");
  }
  if (code === "Enter" && event.altKey) { event.preventDefault(); toggleFullscreen(); }
  if (code === "KeyF" || key === "f") {
    event.preventDefault();
    toggleVehicleDriving();
  }
  if (code === "KeyE" || key === "e") {
    event.preventDefault();
    if (input.forward === 0 && input.strafe === 0) {
      chase.playOneShot?.("Grip");
      triggerInteraction();
    }
  }
  if (code === "ShiftLeft" || code === "ShiftRight" || key === "shift") {
    input.sprint = true;
  }
  if (code === "KeyR" || key === "r") {
    resetGame();
  }
  if (code === "Space" || key === " ") {
    event.preventDefault();
    if (!state.driving && !state.ended) {
      chase.seated = false;
      chase.playOneShot?.("Jump");
    }
  }
  if (code === "KeyG" || key === "g") {
    event.preventDefault();
    chase.playOneShot?.("Point");
    triggerActiveWeapon();
  }
  if ((code === "KeyX" || key === "x") && !state.driving && !state.ended) {
    // Sit and rest: recovers stamina and fear slowly until Chase moves again.
    chase.seated = !chase.seated;
    if (chase.seated) chase.playOneShot?.("Sit"); else chase.stopOneShot?.();
  }
  if ((code === "KeyT" || key === "t") && !state.driving && !state.ended) {
    chase.seated = false;
    chase.playOneShot?.("Wave");
  }
  if ((code === "KeyC" || key === "c") && new URLSearchParams(location.search).has("dev")) {
    state.reviewMode = !state.reviewMode;
    if (state.reviewMode) {
      setReviewOrbitDefaults();
      hideOverlay();
    } else if (state.missionComplete) {
      setOverlay(
        "Mission Complete",
        "Safehouse Secured!",
        `Chase made it home alive with $${state.cash} cash, all ${state.candy} loot stashes, and survived No-Face's chase.`
      );
    } else if (state.missionFailed) {
      setOverlay(
        "Game Over",
        "Chase Was Caught",
        "No-Face cornered Chase in the shadows of Covington block."
      );
    }
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key ? event.key.toLowerCase() : "";
  const code = event.code;

  if (code === "ArrowUp" || key === "arrowup" || key === "up" || code === "KeyW" || key === "w") {
    input.keyboardWPressed = false;
    if (!input.leftMouseDown) {
      input.forward = 0;
    }
  }
  if ((code === "ArrowDown" || key === "arrowdown" || key === "down" || code === "KeyS" || key === "s") && input.forward < 0) {
    input.forward = 0;
  }
  if ((code === "ArrowLeft" || key === "arrowleft" || key === "left" || code === "KeyA" || key === "a") && input.strafe < 0) {
    input.strafe = 0;
  }
  if ((code === "ArrowRight" || key === "arrowright" || key === "right" || code === "KeyD" || key === "d") && input.strafe > 0) {
    input.strafe = 0;
  }
  if (code === "KeyQ" || key === "q") {
    input.turn = 0;
  }
  if (code === "KeyE" || key === "e") {
    input.turn = 0;
  }
  if (code === "ShiftLeft" || code === "ShiftRight" || key === "shift") {
    input.sprint = false;
  }
});

// Pointer-lock mouse look (click the scene; Esc releases). Wheel adjusts camera distance.
document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== canvas || state.menu) return;
  setInputDevice("keyboard");
  const sens = settings.camSensitivity / 100;
  markCameraInput();
  input.yaw -= event.movementX * 0.0032 * sens;
  input.pitch = THREE.MathUtils.clamp(input.pitch - event.movementY * 0.0024 * sens * (settings.invertY ? -1 : 1), -0.55, 0.9);
});
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  settings.camDistance = THREE.MathUtils.clamp(settings.camDistance + Math.sign(event.deltaY) * 0.5, 2.5, 9);
  persistSettings();
}, { passive: false });
canvas.addEventListener("click", () => {
  if (!state.menu && !matchMedia("(pointer: coarse)").matches && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
});
document.addEventListener("pointerlockchange", () => {
  if (!document.pointerLockElement && !state.menu && !state.ended && state.started !== false && window.__hhPointerLockPause !== false) openPause?.();
});

canvas.addEventListener("pointerdown", (event) => {
  setInputDevice(event.pointerType === "touch" ? "touch" : "keyboard");
  ensureAudio();
  startSpookyMusic();
  
  if (event.button === 0) {
    if (state.activeWeapon !== "bomb") {
      triggerActiveWeapon();
    } else {
      input.leftMouseDown = true;
      input.forward = 1;
    }
  } else if (event.button === 2) {
    input.dragging = true;
    input.lastX = event.clientX;
    input.lastY = event.clientY;
  }
});

window.addEventListener("pointermove", (event) => {
  if (!input.dragging) return;
  const dx = event.clientX - input.lastX;
  const dy = event.clientY - input.lastY;
  input.lastX = event.clientX;
  input.lastY = event.clientY;
  const sens = settings.camSensitivity / 100;
  markCameraInput();
  input.yaw -= dx * 0.006 * sens;
  input.pitch = THREE.MathUtils.clamp(
    input.pitch - dy * 0.004 * sens * (settings.invertY ? -1 : 1),
    state.reviewMode ? -0.3 : -0.65,
    state.reviewMode ? 0.4 : 0.9
  );
});

window.addEventListener("pointerup", (event) => {
  if (event.button === 0) {
    input.leftMouseDown = false;
    if (!input.keyboardWPressed) {
      input.forward = 0;
    }
  } else if (event.button === 2) {
    input.dragging = false;
  }
});

canvas.addEventListener("contextmenu", (event) => event.preventDefault());

if (hud.restartBtn) {
  hud.restartBtn.addEventListener("click", () => {
    resetGame();
  });
}

// Wire up screen panel buttons for mouse-only actions
if (hud.btnThrow) {
  hud.btnThrow.addEventListener("click", (e) => {
    e.stopPropagation();
    throwCandyBomb();
  });
}

if (hud.btnInteract) {
  hud.btnInteract.addEventListener("click", (e) => {
    e.stopPropagation();
    triggerInteraction();
  });
}

// CAULDRON BREWING RECIPES & UI SYSTEM
let cauldronSelectedCandies = [];

const cauldronMenu = document.getElementById("cauldronMenu");
const btnCancelBrew = document.getElementById("btnCancelBrew");
const btnConfirmBrew = document.getElementById("btnConfirmBrew");
const slot1El = document.getElementById("slot1");
const slot2El = document.getElementById("slot2");
const outcomeTextEl = document.getElementById("outcomeText");

const mutationRecipes = {
  "candyCorn+candyCorn": { name: "Golden Witch Hat Upgrade (+$300 Cash)", reward: "cash300" },
  "candyCorn+chocolateSkull": { name: "Skeleton Ghost Costume", reward: "costumeSkeleton" },
  "chocolateSkull+candyCorn": { name: "Skeleton Ghost Costume", reward: "costumeSkeleton" },
  "candyCorn+gummyWorm": { name: "Warlock Speed Potion (Full Stamina, HP & Cash)", reward: "potionSpeed" },
  "gummyWorm+candyCorn": { name: "Warlock Speed Potion (Full Stamina, HP & Cash)", reward: "potionSpeed" },
  "candyCorn+sourPumpkin": { name: "6 Fire Candy Bombs", reward: "fireBombs" },
  "sourPumpkin+candyCorn": { name: "6 Fire Candy Bombs", reward: "fireBombs" },
  "chocolateSkull+chocolateSkull": { name: "Grim Reaper Slasher Costume", reward: "costumeGrim" },
  "chocolateSkull+gummyWorm": { name: "Warlock Speed Potion", reward: "potionSpeed" },
  "gummyWorm+chocolateSkull": { name: "Warlock Speed Potion", reward: "potionSpeed" },
  "chocolateSkull+sourPumpkin": { name: "Golden Crown Upgrade (+$250 Cash)", reward: "cash250" },
  "sourPumpkin+chocolateSkull": { name: "Golden Crown Upgrade (+$250 Cash)", reward: "cash250" },
  "gummyWorm+gummyWorm": { name: "Warlock Speed Potion (Full Stamina, HP & Cash)", reward: "potionSpeed" },
  "gummyWorm+sourPumpkin": { name: "Black Cat Shadow Costume", reward: "costumeCat" },
  "sourPumpkin+gummyWorm": { name: "Black Cat Shadow Costume", reward: "costumeCat" },
  "sourPumpkin+sourPumpkin": { name: "Legendary Pumpkin King Costume", reward: "costumePumpkin" }
};

function openCauldronMenu() {
  if (!cauldronMenu) return;
  input.forward = 0;
  input.strafe = 0;
  input.turn = 0;
  cauldronSelectedCandies = [];
  updateCauldronMenuUI();
  cauldronMenu.classList.remove("hidden");
}

function closeCauldronMenu() {
  if (cauldronMenu) {
    cauldronMenu.classList.add("hidden");
  }
}

function updateCauldronMenuUI() {
  if (document.getElementById("countCandyCorn")) {
    document.getElementById("countCandyCorn").textContent = state.inventory.candyCorn || 0;
  }
  if (document.getElementById("countChocolateSkull")) {
    document.getElementById("countChocolateSkull").textContent = state.inventory.chocolateSkull || 0;
  }
  if (document.getElementById("countGummyWorm")) {
    document.getElementById("countGummyWorm").textContent = state.inventory.gummyWorm || 0;
  }
  if (document.getElementById("countSourPumpkin")) {
    document.getElementById("countSourPumpkin").textContent = state.inventory.sourPumpkin || 0;
  }

  document.querySelectorAll(".inventory-item").forEach(item => {
    const type = item.getAttribute("data-type");
    const occurrences = cauldronSelectedCandies.filter(c => c === type).length;
    if (occurrences > 0) {
      item.classList.add("selected");
    } else {
      item.classList.remove("selected");
    }
  });

  const slot1Val = cauldronSelectedCandies[0];
  const slot2Val = cauldronSelectedCandies[1];
  
  const friendlyNames = {
    candyCorn: "Candy Corn",
    chocolateSkull: "Chocolate Skull",
    gummyWorm: "Gummy Worm",
    sourPumpkin: "Sour Pumpkin"
  };

  if (slot1El) {
    slot1El.textContent = slot1Val ? friendlyNames[slot1Val] : "Empty";
    slot1El.className = slot1Val ? "slot filled" : "slot";
  }
  if (slot2El) {
    slot2El.textContent = slot2Val ? friendlyNames[slot2Val] : "Empty";
    slot2El.className = slot2Val ? "slot filled" : "slot";
  }

  if (slot1Val && slot2Val) {
    const key = `${slot1Val}+${slot2Val}`;
    const recipe = mutationRecipes[key];
    if (recipe) {
      outcomeTextEl.textContent = `Creates: ${recipe.name}`;
      btnConfirmBrew.disabled = false;
    } else {
      outcomeTextEl.textContent = "Unknown Recipe Mutation";
      btnConfirmBrew.disabled = true;
    }
  } else {
    outcomeTextEl.textContent = "Select two candies to preview mutation...";
    btnConfirmBrew.disabled = true;
  }
}

document.querySelectorAll(".inventory-item").forEach(item => {
  item.addEventListener("click", () => {
    ensureAudio();
    const type = item.getAttribute("data-type");
    const owned = state.inventory[type] || 0;
    const selectedCount = cauldronSelectedCandies.filter(c => c === type).length;
    
    if (selectedCount >= owned) {
      showToast(`No more ${type} available in bag!`);
      playTone(120, 60, 0.25, "sawtooth", 0.2);
      return;
    }

    if (cauldronSelectedCandies.length >= 2) {
      cauldronSelectedCandies.shift();
    }
    cauldronSelectedCandies.push(type);
    
    playTone(440, 560, 0.1, "sine", 0.15);
    updateCauldronMenuUI();
  });
});

if (btnCancelBrew) {
  btnCancelBrew.addEventListener("click", () => {
    ensureAudio();
    playTone(330, 220, 0.1, "sine", 0.1);
    closeCauldronMenu();
  });
}

if (btnConfirmBrew) {
  btnConfirmBrew.addEventListener("click", () => {
    ensureAudio();
    const slot1 = cauldronSelectedCandies[0];
    const slot2 = cauldronSelectedCandies[1];
    if (!slot1 || !slot2) return;

    if ((state.inventory[slot1] || 0) < 1 || (state.inventory[slot2] || 0) < 1) {
      showToast("Insufficient candies to brew!");
      return;
    }

    if (slot1 === slot2 && (state.inventory[slot1] || 0) < 2) {
      showToast("Need 2 candies of this type to brew!");
      return;
    }

    state.inventory[slot1]--;
    state.inventory[slot2]--;
    state.candy = Object.values(state.inventory).reduce((a, b) => a + b, 0);

    closeCauldronMenu();

    if (world.cauldronPos) {
      triggerCauldronBurst(world.cauldronPos);
    }

    playTone(220, 780, 0.45, "triangle", 0.45);
    setTimeout(() => playTone(640, 180, 0.28, "sawtooth", 0.35), 100);

    const recipeKey = `${slot1}+${slot2}`;
    const recipe = mutationRecipes[recipeKey];
    
    if (recipe) {
      if (recipe.reward === "costumeSkeleton") {
        applyChaseCostume(chase, 4);
        showToast("ðŸ”® Mutated: Skeleton Ghost Costume!");
        setRadio("Cauldron mutated! Chase is dressed as a Skeleton Ghost.");
      } else if (recipe.reward === "costumeCat") {
        applyChaseCostume(chase, 5);
        showToast("ðŸ”® Mutated: Black Cat Shadow Costume!");
        setRadio("Cauldron mutated! Chase is dressed as a glowing Black Cat.");
      } else if (recipe.reward === "costumeGrim") {
        applyChaseCostume(chase, 3);
        showToast("ðŸ”® Mutated: Grim Slasher Costume!");
        setRadio("Cauldron mutated! Chase is dressed as the Grim Slasher.");
      } else if (recipe.reward === "costumePumpkin") {
        applyChaseCostume(chase, 1);
        showToast("ðŸ”® Mutated: Legendary Pumpkin King Costume!");
        setRadio("Cauldron mutated! Chase is wearing the glowing Pumpkin fit.");
      } else if (recipe.reward === "fireBombs") {
        state.eggs += 6;
        state.upgrades.stickyEggs = true;
        showToast("ðŸ”® Mutated: 6 Fire Candy Bombs!");
        setRadio("Cauldron mutated! Obtained double-strength Fire Candy Bombs.");
      } else if (recipe.reward === "potionSpeed") {
        state.health = Math.min(100, state.health + 30);
        state.stamina = 100;
        state.cash += 100;
        showToast("ðŸ”® Mutated: Warlock Speed Potion (+$100 Cash, +30 HP)!");
        setRadio("Cauldron mutated! Drank speed potion: stamina refueled, health gained.");
      } else if (recipe.reward === "cash250") {
        state.cash += 250;
        showToast("ðŸ”® Mutated: Golden Crown Upgrade (+$250 Cash)!");
        setRadio("Cauldron mutated! Earned $250 gold payout.");
      } else if (recipe.reward === "cash300") {
        state.cash += 300;
        showToast("ðŸ”® Mutated: Golden Witch Hat (+$300 Cash)!");
        setRadio("Cauldron mutated! Brewed a pure gold Witch Hat worth $300.");
      }
    }

    refreshHUD();
  });
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => showToast("Fullscreen is not available here."));
}

function toggleVehicleDriving() {
  if (state.ended || state.reviewMode) return;

  if (state.driving) {
    audio.carDoor(false);
    const car = state.activeCar;
    if (!car) return;
    state.driving = false;
    state.activeCar = null;
    
    audio.setEngine(false);
    car.speed = 0;
    const exitSpot = findExitSpot(car);
    chase.group.position.set(exitSpot.x, 0, exitSpot.z);
    chase.group.rotation.y = car.angle;
    chase.group.visible = true;
    showToast("Exited vehicle.");
    soundUpgrade();
    refreshHUD();
  } else {
    let nearest = null;
    let minDist = 3.2;
    for (const car of world.cars) {
      if (car.type === "traffic") continue;
      const d = chase.group.position.distanceTo(car.group.position);
      if (d < minDist) {
        minDist = d;
        nearest = car;
      }
    }

    if (nearest) {
      state.driving = true;
      audio.carDoor(true);
      state.activeCar = nearest;
      chase.group.visible = false;
      showToast("Entered vehicle. W/S to drive, A/D to steer, F to exit.");
      setRadio("Chase hijacked a parked ride. W/S to drive, A/D to steer.");
      soundUpgrade();
      refreshHUD();
    } else {
      showToast("No parked car nearby to enter!");
      soundFail();
    }
  }
}

function cycleWeapon() {
  const weapons = ["bomb", "gatling", "mine"];
  const currIndex = weapons.indexOf(state.activeWeapon);
  state.activeWeapon = weapons[(currIndex + 1) % weapons.length];
  
  const friendlyNames = {
    bomb: "Sticky Candy Bomb",
    gatling: "Candy Corn Gatling",
    mine: "Gummy Web Mine"
  };
  showToast(`Equipped: ${friendlyNames[state.activeWeapon]}`);
  soundPickup();
}

// INITIAL RUN
resetGame();
updateCamera(0.016);

// QA harness: only exposed with ?dev so automated acceptance tests can read
// state and place Chase next to objectives. Never active in normal play.
if (new URLSearchParams(location.search).has("dev")) {
  window.__hh = {
    get state() { return state; },
    zones: () => world.zones.map(z => ({ type: z.type, x: z.ring.position.x, z: z.ring.position.z, r: z.radius })),
    chasePos: () => chase.group.position.toArray().map(v => +v.toFixed(2)),
    placeAt(type) {
      const z = world.zones.find(q => q.type === type);
      if (!z) return false;
      chase.group.position.set(z.ring.position.x, 0, z.ring.position.z + 0.3);
      return true;
    },
    current: () => currentMissionZone()?.type ?? null,
    // Camera steering for automated walkthroughs (equivalent to mouse look).
    setYaw: (y) => { input.yaw = y; markCameraInput(); },
    setPitch: (p) => { input.pitch = p; },
    goto: (x, z) => { chase.group.position.set(x, 0, z); },
    audioState: () => ({ attached: audio.isAttached(), ctx: listener.ctx?.state ?? "none", buses: Object.keys(audio.getBuses()) }),
    cars: () => world.cars.map(c => ({ type: c.type || "parked", x: c.group.position.x, z: c.group.position.z, speed: c.speed })),
    placeNearCar: () => { const c = world.cars.find(c => c.type !== "traffic"); if (!c) return false; const a = c.angle || 0; chase.group.position.set(c.group.position.x + Math.cos(a) * 2.0, 0, c.group.position.z - Math.sin(a) * 2.0); return true; },
    blockedAt: (x, z, r = 0.5, vehicle = r >= 1) => pointBlocked(x, z, r, vehicle),
    startAudioCapture: () => { const b = audio.getBuses(); if (!b.master) return false; const ac = b.master.context; const dest = ac.createMediaStreamDestination(); b.master.connect(dest); const rec = new MediaRecorder(dest.stream, { mimeType: "audio/webm" }); const chunks = []; rec.ondataavailable = e => chunks.push(e.data); rec.start(1000); window.__hhRec = { rec, chunks, dest, b }; return true; },
    stopAudioCapture: () => new Promise(res => { const r = window.__hhRec; if (!r) return res(null); r.rec.onstop = async () => { r.b.master.disconnect(r.dest); const buf = await new Blob(r.chunks, { type: "audio/webm" }).arrayBuffer(); let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); res(btoa(s)); }; r.rec.stop(); }),
    cityKit: () => !!cityAssets && world.cars.every(c => !!c.rig),
    drive: () => { const c = state.activeCar; return c ? { x: c.group.position.x, z: c.group.position.z, angle: c.angle, speed: c.speed } : null; },
    zoneTargets: () => world.zones.map(z => ({ type: z.type, x: z.ring.position.x, z: z.ring.position.z, r: z.radius })),
    audioFx: () => ["candy","bombThrow","bombBurst","stun","uiClick","victory","brake","carDoor","purchase","setMenuDuck"].filter(k => typeof audio[k] === "function").length,
    // Same planner the in-game driving guidance uses.
    vehiclePath: (type) => { const z = world.zones.find(q => q.type === type); return state.activeCar && z ? vehiclePath(state.activeCar, z) : null; },
    adaptiveScale: () => adaptiveScale,
    activeSpeed: () => state.activeCar ? state.activeCar.speed : null,
    noFacePos: () => noFace ? [noFace.group.position.x, noFace.group.position.z] : null,
    solids: (vehicle = false) => world.solids.filter(s => s.minX !== undefined && (vehicle || !s.carOnly) && !(state.activeCar && s.car === state.activeCar)).map(s => [s.minX, s.maxX, s.minZ, s.maxZ]),
    target: () => { const z = currentMissionZone(); return z ? { type: z.type, x: z.ring.position.x, z: z.ring.position.z, r: z.radius } : null; },
    renderInfo: () => { let lights = 0, meshes = 0, transparent = 0; scene.traverse(o => { if (o.isLight) lights++; if (o.isMesh) { meshes++; if (o.material?.transparent) transparent++; } }); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geoms: renderer.info.memory.geometries, tex: renderer.info.memory.textures, programs: renderer.info.programs?.length, lights, meshes, transparent }; }
  };
}

// Graphics quality selector (persists and reloads to rebuild the renderer).
const graphicsSelect = document.getElementById("graphicsQuality");
if (graphicsSelect) {
  graphicsSelect.value = graphicsPresetName;
  graphicsSelect.addEventListener("change", () => {
    setGraphicsPresetName(graphicsSelect.value);
    const url = new URL(location.href);
    url.searchParams.delete("quality");
    location.replace(url.toString());
  });
}

// Resolution scale slider (applies live, persists).
const renderScaleInput = document.getElementById("renderScale");
const renderScaleLabel = document.getElementById("renderScaleValue");
if (renderScaleInput) {
  renderScaleInput.value = String(Math.round(renderScale * 100));
  if (renderScaleLabel) renderScaleLabel.textContent = renderScaleInput.value + "%";
  renderScaleInput.addEventListener("input", () => {
    renderScale = Number(renderScaleInput.value) / 100;
    try { localStorage.setItem("hh.renderScale", String(renderScale)); } catch { /* ignore */ }
    if (renderScaleLabel) renderScaleLabel.textContent = renderScaleInput.value + "%";
    renderer.setPixelRatio(basePixelRatio());
    composer.setPixelRatio(basePixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  });
}

// ---------------------------------------------------------------------------
// Audio settings
function applyAudioSettings() {
  if (!listener.ctx) return;
  const t = listener.ctx.currentTime;
  listener.gain.gain.setTargetAtTime(0.38 * (settings.master / 100), t, 0.05);
  listener.musicGain.gain.setTargetAtTime(1.45 * (settings.music / 100), t, 0.05);
  audio.setBusLevels({ ambience: settings.ambience / 100, sfx: settings.sfx / 100 });
}

// ---------------------------------------------------------------------------
// Save / load
function serializeGame() {
  return {
    mission: state.mission,
    story: { ...state.story },
    upgrades: { ...state.upgrades },
    carUpgrades: { ...state.carUpgrades },
    cash: state.cash, candy: state.candy, eggs: state.eggs,
    inventory: { ...state.inventory },
    ammo: { ...state.ammo },
    activeWeapon: state.activeWeapon,
    costumeIndex: state.costumeIndex,
    health: state.health, fear: state.fear, stamina: state.stamina,
    timeLeft: state.timeLeft,
    missionComplete: state.missionComplete,
    player: { x: chase.group.position.x, z: chase.group.position.z, rot: chase.group.rotation.y },
    camera: { yaw: input.yaw, pitch: input.pitch },
    candies: world.candies.map(c => c.collected),
    cars: world.cars.map(c => ({ x: c.group.position.x, z: c.group.position.z, angle: c.angle ?? c.group.rotation.y })),
    noFace: noFace ? { x: noFace.group.position.x, z: noFace.group.position.z } : null,
    settings: { graphics: graphicsPresetName }
  };
}

const finite = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const clampWorld = v => THREE.MathUtils.clamp(v, -48, 48);

function applySaveData(d) {
  resetGame();
  const missions = ["costume", "garage", "ward", "beacon", "escape"];
  state.mission = missions.includes(d.mission) ? d.mission : "costume";
  Object.assign(state.story, d.story || {});
  Object.assign(state.upgrades, d.upgrades || {});
  Object.assign(state.carUpgrades, d.carUpgrades || {});
  Object.assign(state.inventory, d.inventory || {});
  Object.assign(state.ammo, d.ammo || {});
  if (typeof d.activeWeapon === "string") state.activeWeapon = d.activeWeapon;
  state.cash = finite(d.cash, 0); state.candy = finite(d.candy, 0); state.eggs = finite(d.eggs, 12);
  state.health = THREE.MathUtils.clamp(finite(d.health, 100), 1, 100);
  state.fear = THREE.MathUtils.clamp(finite(d.fear, 8), 0, 100);
  state.stamina = THREE.MathUtils.clamp(finite(d.stamina, 100), 0, 100);
  state.timeLeft = THREE.MathUtils.clamp(finite(d.timeLeft, state.missionDuration), 15, state.missionDuration);
  state.costumeIndex = Math.abs(Math.trunc(finite(d.costumeIndex, 0))) % costumeStyles.length;
  applyChaseCostume(chase, state.costumeIndex);
  if (d.player) {
    chase.group.position.set(clampWorld(finite(d.player.x, spawn.x)), 0, clampWorld(finite(d.player.z, spawn.z)));
    chase.group.rotation.y = finite(d.player.rot, Math.PI);
  }
  if (d.camera) { input.yaw = finite(d.camera.yaw, input.yaw); input.pitch = finite(d.camera.pitch, input.pitch); }
  (d.candies || []).forEach((collected, i) => {
    const c = world.candies[i];
    if (c && collected) { c.collected = true; c.group.visible = false; }
  });
  (d.cars || []).forEach((s, i) => {
    const car = world.cars[i];
    if (!car || !s) return;
    car.group.position.set(clampWorld(finite(s.x, car.x)), 0, clampWorld(finite(s.z, car.z)));
    car.angle = finite(s.angle, car.rotation);
    car.group.rotation.y = car.angle;
    world.updateCarSolid(car);
  });
  if (state.carUpgrades.underglow !== "none") {
    world.cars.forEach(car => { car.underglow.color.setHex(0x55ff00); car.underglow.intensity = 3.8; });
  }
  if (noFace && d.noFace) noFace.group.position.set(clampWorld(finite(d.noFace.x, 30)), 0, clampWorld(finite(d.noFace.z, -25)));
  if (d.missionComplete) { state.missionComplete = true; state.ended = true; }
  refreshHUD();
}

let autosaveTimer = 0;
let lastSaveSignature = "";
const saveSignature = () => state.mission + "|" + state.candy + "|" + state.missionComplete;
function saveNow(reason = "manual") {
  if (state.missionFailed) return { ok: false, reason: "Cannot save after failing" };
  const result = writeSave(serializeGame());
  if (result.ok) lastSaveSignature = saveSignature();
  else if (reason === "manual") console.warn("Save failed:", result.reason);
  return result;
}
function autosaveTick(dt) {
  if (state.missionFailed || state.reviewMode) return;
  autosaveTimer += dt;
  // Save immediately on progress changes, otherwise every 30 seconds.
  if (saveSignature() !== lastSaveSignature || autosaveTimer > 30) {
    autosaveTimer = 0;
    saveNow("auto");
  }
}

// ---------------------------------------------------------------------------
// Menus
const menuRoot = document.getElementById("menuRoot");
const screens = {};
document.querySelectorAll("#menuRoot .menu-screen").forEach(el => { screens[el.dataset.screen] = el; });
const menuStatus = document.getElementById("menuStatus");
const pauseStatus = document.getElementById("pauseStatus");
const hudRoot = document.getElementById("hud");
const minimapRoot = document.getElementById("gpsMinimap");

menuRoot.addEventListener("click", e => { if (e.target.closest("button")) audio.uiClick(); });
function showScreen(name) {
  Object.entries(screens).forEach(([k, el]) => el.classList.toggle("hidden", k !== name));
  menuRoot.classList.remove("hidden");
  const first = screens[name]?.querySelector("button:not([disabled]), input, select");
  first?.focus({ preventScroll: true });
}
function setGameplayUiVisible(visible) {
  hudRoot?.classList.toggle("hidden", !visible);
  minimapRoot?.classList.toggle("hidden", !visible);
  updateTouchVisibility();
}
function openTitle() {
  audio.setEngine(false);
  state.menu = "title"; state.menuStack = [];
  const btn = document.getElementById("btnContinue");
  const save = readSave();
  btn.disabled = !save;
  btn.title = save ? "Saved " + new Date(save.savedAt).toLocaleString() : "No saved game yet";
  menuStatus.textContent = save?.source === "backup" ? "Your latest save was damaged. Continue will use the backup save." : "";
  setGameplayUiVisible(false);
  hideOverlay();
  showScreen("title");
}
function openPause() {
  audio.setMenuDuck(true); audio.setEngine(false);
  if (state.menu) return;
  audio.setEngine(false);
  state.menu = "pause"; state.menuStack = [];
  input.forward = 0; input.strafe = 0; input.sprint = false; input.turn = 0;
  pauseStatus.textContent = "";
  setGameplayUiVisible(false);
  showScreen("pause");
}
function closeMenus() {
  state.menu = null; state.menuStack = [];
  menuRoot.classList.add("hidden");
  audio.setMenuDuck(false);
  setGameplayUiVisible(true);
  clock.getDelta(); // don't apply menu time as one big frame
  ensureAudio();
  startSpookyMusic();
}
function openSub(name) {
  state.menuStack.push(state.menu);
  state.menu = name;
  showScreen(name);
}
function menuBack() {
  const prev = state.menuStack.pop() || "title";
  state.menu = prev;
  showScreen(prev);
}

menuRoot.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn || btn.disabled) return;
  const a = btn.dataset.action;
  ensureAudio();
  soundPickup();
  if (a === "new") { resetGame(); saveNow("auto"); closeMenus(); }
  else if (a === "continue") {
    const save = readSave();
    if (!save) { menuStatus.textContent = "No saved game was found."; return; }
    applySaveData(save.data);
    closeMenus();
    showToast(save.source === "backup" ? "Loaded backup save." : "Welcome back.");
  }
  else if (a === "resume") closeMenus();
  else if (a === "fullscreen") toggleFullscreen();
  else if (a === "save") { const r = saveNow("manual"); pauseStatus.textContent = r.ok ? "Game saved." : "Could not save: " + r.reason; }
  else if (a === "restart") { resetGame(); closeMenus(); }
  else if (a === "title") { if (!state.missionFailed) saveNow("auto"); openTitle(); }
  else if (a === "settings" || a === "controls" || a === "credits") openSub(a);
  else if (a === "back") menuBack();
  else if (a === "quit") {
    saveNow("auto");
    // Desktop/mobile shells expose a native exit; a browser tab can only close itself if script-opened.
    if (window.hhNative?.quit) window.hhNative.quit();
    else { window.close(); menuStatus.textContent = "Progress saved. You can close this tab."; }
  }
});

// Settings bindings
function bindRange(id, key, apply) {
  const el = document.getElementById(id);
  const out = document.getElementById(id + "Out");
  if (!el) return;
  el.value = String(settings[key]);
  if (out) out.textContent = settings[key] + "%";
  el.addEventListener("input", () => {
    settings[key] = Number(el.value);
    if (out) out.textContent = el.value + "%";
    persistSettings();
    apply?.();
  });
}
bindRange("volMaster", "master", applyAudioSettings);
bindRange("volMusic", "music", applyAudioSettings);
bindRange("volSfx", "sfx", () => { applyAudioSettings(); soundPickup(); });
bindRange("volAmbience", "ambience", applyAudioSettings);
bindRange("camSensitivity", "camSensitivity");
bindRange("padSensitivity", "padSensitivity");
bindRange("padDeadzone", "padDeadzone");
// Brightness scales the global night lighting. (Tone-mapping exposure is not
// applied when rendering through the EffectComposer, so scale lights instead.)
const baseLightLevels = { ambient: ambientLight.intensity, hemi: hemiLight.intensity, moon: moonLight.intensity };
function applyBrightness() {
  const k = settings.brightness / 100;
  ambientLight.intensity = baseLightLevels.ambient * k;
  hemiLight.intensity = baseLightLevels.hemi * k;
  moonLight.intensity = baseLightLevels.moon * Math.sqrt(k);
  renderer.toneMappingExposure = BASE_EXPOSURE;
}
bindRange("brightness", "brightness", applyBrightness);
applyBrightness();
function bindCheck(id, key, apply) {
  const el = document.getElementById(id);
  if (!el) return;
  el.checked = !!settings[key];
  el.addEventListener("change", () => { settings[key] = el.checked; persistSettings(); apply?.(); });
}
bindCheck("invertY", "invertY");
bindCheck("reduceFlashes", "reduceFlashes");
bindCheck("showTouch", "showTouch", () => updateTouchVisibility());

// Save before a graphics-preset reload; save on tab close; pause when hidden.
document.getElementById("graphicsQuality")?.addEventListener("change", () => {
  if (state.menuStack.includes("pause")) saveNow("auto");
}, { capture: true });
window.addEventListener("beforeunload", () => { if (!state.menu && !state.missionFailed) saveNow("auto"); });
document.addEventListener("visibilitychange", () => { if (document.hidden && !state.menu) openPause(); });

// ---------------------------------------------------------------------------
// Touch controls
const touchState = { sprint: false, stickId: null, lookId: null, ox: 0, oy: 0, lx: 0, ly: 0 };
const touchRoot = document.getElementById("touchControls");
const touchStick = document.getElementById("touchStick");
const touchKnob = document.getElementById("touchKnob");
function updateTouchVisibility() {
  touchRoot?.classList.toggle("hidden", !(settings.showTouch && !state.menu));
}
if (touchStick) {
  touchStick.addEventListener("pointerdown", e => {
    setInputDevice("touch");
    touchState.stickId = e.pointerId;
    touchStick.setPointerCapture(e.pointerId);
    const r = touchStick.getBoundingClientRect();
    touchState.ox = r.left + r.width / 2; touchState.oy = r.top + r.height / 2;
  });
  touchStick.addEventListener("pointermove", e => {
    if (e.pointerId !== touchState.stickId) return;
    const max = 48;
    let dx = e.clientX - touchState.ox, dy = e.clientY - touchState.oy;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx *= max / len; dy *= max / len; }
    touchKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.strafe = dx / max; input.forward = -dy / max;
  });
  const end = e => {
    if (e.pointerId !== touchState.stickId) return;
    touchState.stickId = null; touchKnob.style.transform = ""; input.strafe = 0; input.forward = 0;
  };
  touchStick.addEventListener("pointerup", end);
  touchStick.addEventListener("pointercancel", end);
}
touchRoot?.querySelectorAll("button[data-touch]").forEach(b => {
  const t = b.dataset.touch;
  b.addEventListener("pointerdown", e => {
    e.preventDefault(); setInputDevice("touch"); ensureAudio();
    if (t === "interact") { chase.playOneShot?.("Grip"); triggerInteraction(); }
    if (t === "jump" && !state.driving) chase.playOneShot?.("Jump");
    if (t === "bomb") { chase.playOneShot?.("Point"); triggerActiveWeapon(); }
    if (t === "sprint") { touchState.sprint = !touchState.sprint; input.sprint = touchState.sprint; b.classList.toggle("active", touchState.sprint); }
    if (t === "pause") openPause();
  });
});
// Drag on the right part of the screen to look around on touch devices.
canvas.addEventListener("touchstart", e => {
  const t = e.changedTouches[0];
  if (t.clientX > window.innerWidth * 0.4) { touchState.lookId = t.identifier; touchState.lx = t.clientX; touchState.ly = t.clientY; }
}, { passive: true });
canvas.addEventListener("touchmove", e => {
  for (const t of e.changedTouches) {
    if (t.identifier !== touchState.lookId) continue;
    const sens = settings.camSensitivity / 100;
    input.yaw -= (t.clientX - touchState.lx) * 0.008 * sens;
    input.pitch = THREE.MathUtils.clamp(input.pitch - (t.clientY - touchState.ly) * 0.005 * sens * (settings.invertY ? -1 : 1), -0.55, 0.9);
    touchState.lx = t.clientX; touchState.ly = t.clientY;
  }
}, { passive: true });
canvas.addEventListener("touchend", e => {
  for (const t of e.changedTouches) if (t.identifier === touchState.lookId) touchState.lookId = null;
}, { passive: true });

// ---------------------------------------------------------------------------
// Gamepad (standard mapping), polled each frame from tick().
let padPrev = [];
let padIndex = null;
function pollGamepad(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...pads].find(p => p && p.connected && p.mapping === "standard");
  if (!gp || gp.index !== padIndex) {
    if (padIndex !== null && inputDevice === "gamepad") {
      input.forward = 0; input.strafe = 0; input.sprint = false;
      setInputDevice("keyboard");
      if (!state.menu && !state.ended) { openPause(); showToast("Controller disconnected. Reconnect and press a button to continue."); }
    }
    padPrev = [];
    padIndex = gp?.index ?? null;
    if (!gp) return;
  }
  const now = gp.buttons.map(b => !!b.pressed);
  const pressed = i => !!now[i];
  const edge = i => !!now[i] && !padPrev[i];
  const stick = (x, y) => {
    const length = Math.min(1, Math.hypot(x, y));
    const deadzone = THREE.MathUtils.clamp(Number(settings.padDeadzone) || 18, 5, 35) / 100;
    if (length <= deadzone) return [0, 0];
    const scale = (length - deadzone) / (1 - deadzone) / Math.hypot(x, y);
    return [x * scale, y * scale];
  };
  const [lx, ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0);
  const [rx, ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0);
  const lt = gp.buttons[6]?.value || 0, rt = gp.buttons[7]?.value || 0;
  if (lx || ly || rx || ry || lt > 0.1 || rt > 0.1 || now.some((v, i) => v && !padPrev[i])) setInputDevice("gamepad");
  if (edge(9)) { if (state.menu === "pause") closeMenus(); else if (!state.menu) openPause(); }
  if (state.menu) {
    const focusables = [...(screens[state.menu]?.querySelectorAll("button:not([disabled]), input, select") || [])];
    const idx = focusables.indexOf(document.activeElement);
    if (edge(13)) focusables[(idx + 1) % focusables.length]?.focus();
    if (edge(12)) focusables[(idx - 1 + focusables.length) % focusables.length]?.focus();
    const el = document.activeElement;
    if (el?.type === "range") {
      if (edge(15)) { el.stepUp(); el.dispatchEvent(new Event("input")); }
      if (edge(14)) { el.stepDown(); el.dispatchEvent(new Event("input")); }
    } else if (el?.tagName === "SELECT" && (edge(15) || edge(14))) {
      el.selectedIndex = THREE.MathUtils.clamp(el.selectedIndex + (edge(15) ? 1 : -1), 0, el.options.length - 1);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (edge(0)) el?.click?.();
    if (edge(1) && state.menuStack.length) menuBack();
    padPrev = now;
    return;
  }
  if (inputDevice === "gamepad") {
    input.strafe = lx;
    input.forward = state.driving && (lt > 0.1 || rt > 0.1) ? rt - lt : -ly;
    input.sprint = pressed(5);
  }
  const sens = THREE.MathUtils.clamp(Number(settings.padSensitivity) || 100, 25, 200) / 100;
  if (rx || ry) markCameraInput();
  input.yaw -= rx * 3 * dt * sens;
  if (edge(11)) { settings.camDistance = settings.camDistance > 6 ? 2.8 : Math.min(9, settings.camDistance + 1.6); persistSettings(); }
  input.pitch = THREE.MathUtils.clamp(input.pitch - ry * 2.1 * dt * sens * (settings.invertY ? -1 : 1), -0.55, 0.9);
  if (edge(0) && !state.driving && !state.ended) { chase.seated = false; chase.playOneShot?.("Jump"); }
  if (edge(2)) { chase.playOneShot?.("Grip"); triggerInteraction(); }
  if (edge(3)) { chase.playOneShot?.("Point"); triggerActiveWeapon(); }
  if (edge(1) && !state.driving && !state.ended) {
    chase.seated = !chase.seated;
    if (chase.seated) chase.playOneShot?.("Sit"); else chase.stopOneShot?.();
  }
  if (edge(12)) chase.playOneShot?.("Wave");
  if (edge(4)) toggleVehicleDriving();
  padPrev = now;
}

if (new URLSearchParams(location.search).has("autostart") && new URLSearchParams(location.search).has("dev")) { resetGame(); closeMenus(); } else openTitle();
// Footstep surface: the two main streets are asphalt; mission buildings are
// wooden porches/indoors; everything else is grass.
function surfaceAt(x, z) {
  for (const zone of world.zones) {
    if (Math.hypot(x - zone.ring.position.x, z - zone.ring.position.z) < zone.radius + 0.8) return "wood";
  }
  if (Math.abs(x) < 8 || Math.abs(z) < 8) return "asphalt";
  return "grass";
}

function pointBlocked(x, z, r = 0.6, vehicle = false) {
  if (Math.abs(x) > 47.5 || Math.abs(z) > 47.5) return true;
  return world.solids.some(s => s.minX !== undefined && (vehicle || !s.carOnly) && x + r > s.minX && x - r < s.maxX && z + r > s.minZ && z - r < s.maxZ);
}

function findExitSpot(car) {
  const a = car.angle ?? car.group.rotation.y;
  const fwd = [Math.sin(a), Math.cos(a)], right = [Math.cos(a), -Math.sin(a)];
  const p = car.group.position;
  for (const [dx, dz] of [[-right[0], -right[1]], [right[0], right[1]], [-fwd[0], -fwd[1]], [fwd[0], fwd[1]]]) {
    for (const d of [2.0, 2.8, 3.6]) {
      const x = p.x + dx * d, z = p.z + dz * d;
      if (!pointBlocked(x, z)) return { x, z };
    }
  }
  return { x: p.x, z: p.z };
}

let lastMissionForSting = state.mission;
let audioMoodTimer = 0;
function updateGameAudio(dt) {
  if (state.mission !== lastMissionForSting) {
    if (!state.missionComplete && state.mission !== "costume") audio.sting("progress");
    lastMissionForSting = state.mission;
  }
  audioMoodTimer -= dt;
  const p = chase.group.position;
  let mood = "street";
  const ward = world.zones.find(z => z.type === "ward");
  const safe = world.zones.find(z => z.type === "safehouse");
  if (ward && Math.hypot(p.x - ward.ring.position.x, p.z - ward.ring.position.z) < 10) mood = "market";
  if (safe && Math.hypot(p.x - safe.ring.position.x, p.z - safe.ring.position.z) < 6) mood = "safehouse";
  audio.updateAmbience({ dt, mood, driving: state.driving, enemyDist: noFace ? p.distanceTo(noFace.group.position) : 99, fear: state.fear });
  audio.setMusicTension(state.fear / 100);
}

// Start the loop last so every module-level binding above is initialised.
tick();
