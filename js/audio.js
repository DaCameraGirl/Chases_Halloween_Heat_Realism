// Procedural audio engine (original, generated in real time with Web Audio).
// Buses: master -> { music, ambience, sfx }. No third-party audio files.
//
// - Ambience: wind (modulated filtered noise), rain, sparse night wildlife
//   (crickets, owl, distant dog), location moods (Hex Market drone, Safehouse
//   warmth), No-Face presence breathing that scales with distance.
// - Effects: surface-aware footsteps, thunder, vehicle engine/tyres/impacts,
//   combat hits, pickups, mission stings.
// - Music: sparse generative minor-key pads with irregular phrasing and a
//   tension layer that follows fear, so there is no fixed short loop.

let ctx = null;
const bus = {};
let noiseBuffer = null;
const amb = {};
const engine = {};
let musicTimer = null;
let started = false;

function makeNoise() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    // Soft pink-ish noise
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
  }
  return buf;
}

function noiseSource(loop = true) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer;
  s.loop = loop;
  s.loopStart = Math.random();
  return s;
}

function env(gainNode, t, peak, attack, release) {
  gainNode.gain.cancelScheduledValues(t);
  gainNode.gain.setValueAtTime(0.0001, t);
  gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
}

/** Attach to an existing AudioContext and master gain. */
export function attachAudio(audioContext, masterGain, musicGain) {
  if (ctx) return;
  ctx = audioContext;
  noiseBuffer = makeNoise();
  bus.master = masterGain;
  bus.music = musicGain;
  bus.ambience = ctx.createGain();
  bus.duck = ctx.createGain();
  bus.ambience.connect(bus.duck).connect(masterGain);
  bus.sfx = ctx.createGain();
  bus.sfx.connect(masterGain);
}

export function getBuses() { return bus; }
export function isAttached() { return !!ctx; }

export function setBusLevels({ music, ambience, sfx }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (music != null && bus.music) bus.music.gain.setTargetAtTime(music, t, 0.05);
  if (ambience != null) bus.ambience.gain.setTargetAtTime(ambience, t, 0.05);
  if (sfx != null) bus.sfx.gain.setTargetAtTime(sfx, t, 0.05);
}

// ---------------------------------------------------------------- ambience
export function startAmbience() {
  if (!ctx || started) return;
  started = true;
  const t = ctx.currentTime;

  // Wind: bandpassed noise with slow, irregular gusts.
  amb.wind = noiseSource();
  amb.windFilter = ctx.createBiquadFilter();
  amb.windFilter.type = "bandpass";
  amb.windFilter.frequency.value = 420;
  amb.windFilter.Q.value = 0.7;
  amb.windGain = ctx.createGain();
  amb.windGain.gain.value = 0.18;
  amb.wind.connect(amb.windFilter).connect(amb.windGain).connect(bus.ambience);
  amb.wind.start(t);

  // Rain: bright hiss plus low patter.
  amb.rain = noiseSource();
  const rainHp = ctx.createBiquadFilter();
  rainHp.type = "highpass";
  rainHp.frequency.value = 2400;
  amb.rainGain = ctx.createGain();
  amb.rainGain.gain.value = 0.09;
  amb.rain.connect(rainHp).connect(amb.rainGain).connect(bus.ambience);
  amb.rain.start(t);

  // Location mood: Hex Market drone and Safehouse warmth (crossfaded in update).
  amb.drone = ctx.createOscillator();
  amb.drone.type = "sawtooth";
  amb.drone.frequency.value = 55;
  const droneLp = ctx.createBiquadFilter();
  droneLp.type = "lowpass";
  droneLp.frequency.value = 240;
  amb.droneGain = ctx.createGain();
  amb.droneGain.gain.value = 0;
  amb.drone.connect(droneLp).connect(amb.droneGain).connect(bus.ambience);
  amb.drone.start(t);

  amb.warm = ctx.createOscillator();
  amb.warm.type = "sine";
  amb.warm.frequency.value = 196;
  amb.warmGain = ctx.createGain();
  amb.warmGain.gain.value = 0;
  amb.warm.connect(amb.warmGain).connect(bus.ambience);
  amb.warm.start(t);

  // No-Face presence: breathy filtered noise, gain driven by proximity.
  amb.breath = noiseSource();
  amb.breathFilter = ctx.createBiquadFilter();
  amb.breathFilter.type = "bandpass";
  amb.breathFilter.frequency.value = 650;
  amb.breathFilter.Q.value = 3;
  amb.breathGain = ctx.createGain();
  amb.breathGain.gain.value = 0;
  amb.breath.connect(amb.breathFilter).connect(amb.breathGain).connect(bus.ambience);
  amb.breath.start(t);

  amb.nextCritter = t + 3 + Math.random() * 5;
  amb.gustPhase = Math.random() * 10;
}

function critter() {
  const t = ctx.currentTime;
  const pick = Math.random();
  if (pick < 0.55) {
    // Cricket chirp train
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "square"; o.frequency.value = 4200 + Math.random() * 400;
      o.connect(g).connect(bus.ambience);
      env(g, t + i * 0.09, 0.012, 0.005, 0.04);
      o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.06);
    }
  } else if (pick < 0.85) {
    // Owl: two soft falling hoots
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "sine";
      const s = t + i * 0.55;
      o.frequency.setValueAtTime(410, s); o.frequency.exponentialRampToValueAtTime(330, s + 0.4);
      o.connect(g).connect(bus.ambience);
      env(g, s, 0.05, 0.06, 0.38);
      o.start(s); o.stop(s + 0.5);
    }
  } else {
    // Distant dog bark (filtered noise + tone, far away)
    const s = noiseSource(false); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    f.type = "bandpass"; f.frequency.value = 700; f.Q.value = 2;
    s.connect(f).connect(g).connect(bus.ambience);
    env(g, t, 0.05, 0.01, 0.16);
    s.start(t); s.stop(t + 0.2);
  }
}

/**
 * Per-frame ambience update.
 * @param {object} p { dt, enemyDist, fear, mood: "street"|"market"|"safehouse"|"indoor", driving, rain }
 */
export function updateAmbience(p) {
  if (!ctx || !started) return;
  const t = ctx.currentTime;
  amb.gustPhase += p.dt;
  const gust = 0.12 + 0.08 * Math.sin(amb.gustPhase * 0.37) + 0.05 * Math.sin(amb.gustPhase * 1.13);
  const muffled = p.mood === "safehouse" || p.mood === "indoor" || p.driving;
  amb.windGain.gain.setTargetAtTime(gust * (muffled ? 0.35 : 1), t, 0.4);
  amb.windFilter.frequency.setTargetAtTime(320 + gust * 900, t, 0.5);
  amb.rainGain.gain.setTargetAtTime((p.rain ?? 1) * (muffled ? 0.03 : 0.085), t, 0.5);
  amb.droneGain.gain.setTargetAtTime(p.mood === "market" ? 0.05 : 0, t, 1.2);
  amb.warmGain.gain.setTargetAtTime(p.mood === "safehouse" ? 0.02 : 0, t, 1.2);
  const near = Math.max(0, 1 - (p.enemyDist ?? 99) / 16);
  amb.breathGain.gain.setTargetAtTime(near * near * 0.22, t, 0.25);
  amb.breathFilter.frequency.setTargetAtTime(500 + 300 * Math.sin(t * 2.1), t, 0.1);
  if (!amb.nextLeaves) amb.nextLeaves = t + 6;
  if (t > amb.nextLeaves) { leaves(); amb.nextLeaves = t + 5 + Math.random() * 12; }
  if (t > amb.nextCritter) {
    if (!muffled && near < 0.3) critter();
    amb.nextCritter = t + 4 + Math.random() * 9;
  }
}

// ---------------------------------------------------------------- effects
/** surface: "asphalt" | "grass" | "wood" | "indoor" */
export function footstep(surface = "asphalt", running = false) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const s = noiseSource(false);
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  const settings = {
    asphalt: { type: "bandpass", freq: 1800, q: 1.4, peak: 0.16, rel: 0.07 },
    grass: { type: "lowpass", freq: 900, q: 0.6, peak: 0.12, rel: 0.12 },
    wood: { type: "bandpass", freq: 600, q: 2.5, peak: 0.2, rel: 0.09 },
    indoor: { type: "bandpass", freq: 1200, q: 1.2, peak: 0.12, rel: 0.06 }
  }[surface] || {};
  f.type = settings.type; f.frequency.value = settings.freq * (0.9 + Math.random() * 0.2); f.Q.value = settings.q;
  s.connect(f).connect(g).connect(bus.sfx);
  env(g, t, settings.peak * (running ? 1.3 : 1) * (0.85 + Math.random() * 0.3), 0.004, settings.rel);
  s.start(t, Math.random() * 1.5); s.stop(t + 0.2);
}

export function thunder(distance = 0.5) {
  if (!ctx) return;
  // Sound arrives after the flash depending on distance.
  const t = ctx.currentTime + 0.25 + distance * 1.8;
  const s = noiseSource(false); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(90, t + 3);
  s.connect(f).connect(g).connect(bus.ambience);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.7 * (1 - distance * 0.5), t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.8);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
  s.start(t); s.stop(t + 3.6);
}

export function impact(strength = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  o.connect(g).connect(bus.sfx);
  env(g, t, Math.min(0.6, 0.2 + strength * 0.25), 0.005, 0.25);
  o.start(t); o.stop(t + 0.3);
  const s = noiseSource(false); const f = ctx.createBiquadFilter(); const g2 = ctx.createGain();
  f.type = "bandpass"; f.frequency.value = 2500; s.connect(f).connect(g2).connect(bus.sfx);
  env(g2, t, Math.min(0.3, 0.1 + strength * 0.12), 0.002, 0.12);
  s.start(t); s.stop(t + 0.15);
}

export function enemyHit() {
  if (!ctx) return;
  const t = ctx.currentTime;
  // Distorted whoosh + low growl
  const s = noiseSource(false); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  f.type = "bandpass"; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(1800, t + 0.15);
  s.connect(f).connect(g).connect(bus.sfx);
  env(g, t, 0.35, 0.01, 0.2);
  s.start(t); s.stop(t + 0.25);
  const o = ctx.createOscillator(); const g2 = ctx.createGain();
  o.type = "sawtooth"; o.frequency.setValueAtTime(90, t); o.frequency.linearRampToValueAtTime(60, t + 0.5);
  o.connect(g2).connect(bus.sfx);
  env(g2, t, 0.12, 0.03, 0.5);
  o.start(t); o.stop(t + 0.6);
}

export function sting(kind = "progress") {
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = kind === "complete" ? [293.7, 349.2, 440, 587.3] : kind === "fail" ? [220, 207.7, 174.6] : [293.7, 440];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = kind === "fail" ? "sawtooth" : "triangle"; o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200;
    o.connect(lp).connect(g).connect(bus.sfx);
    env(g, t + i * 0.12, 0.12, 0.02, kind === "complete" ? 1.4 : 0.6);
    o.start(t + i * 0.12); o.stop(t + i * 0.12 + 1.6);
  });
}

// ---------------------------------------------------------------- vehicle
export function setEngine(active, speed = 0, maxSpeed = 11, throttle = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (active && !engine.osc) {
    engine.osc = ctx.createOscillator(); engine.osc.type = "sawtooth";
    engine.sub = ctx.createOscillator(); engine.sub.type = "square";
    engine.filter = ctx.createBiquadFilter(); engine.filter.type = "lowpass"; engine.filter.frequency.value = 500;
    engine.gain = ctx.createGain(); engine.gain.gain.value = 0;
    engine.tyre = noiseSource(); engine.tyreFilter = ctx.createBiquadFilter(); engine.tyreFilter.type = "bandpass"; engine.tyreFilter.frequency.value = 3000; engine.tyreFilter.Q.value = 4;
    engine.tyreGain = ctx.createGain(); engine.tyreGain.gain.value = 0;
    engine.osc.connect(engine.filter); engine.sub.connect(engine.filter);
    engine.filter.connect(engine.gain).connect(bus.sfx);
    engine.tyre.connect(engine.tyreFilter).connect(engine.tyreGain).connect(bus.sfx);
    engine.osc.start(t); engine.sub.start(t); engine.tyre.start(t);
    engine.gain.gain.setTargetAtTime(0.09, t, 0.3); // ignition swell
  }
  if (!engine.osc) return;
  if (!active) {
    engine.gain.gain.setTargetAtTime(0, t, 0.25);
    engine.tyreGain.gain.setTargetAtTime(0, t, 0.1);
    const { osc, sub, tyre } = engine;
    setTimeout(() => { try { osc.stop(); sub.stop(); tyre.stop(); } catch { /* already stopped */ } }, 1200);
    for (const k of Object.keys(engine)) delete engine[k];
    return;
  }
  const r = Math.min(1, Math.abs(speed) / maxSpeed);
  const rpm = 38 + r * 95 + throttle * 12;
  engine.osc.frequency.setTargetAtTime(rpm, t, 0.08);
  engine.sub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
  engine.filter.frequency.setTargetAtTime(380 + r * 1400 + throttle * 300, t, 0.1);
  engine.gain.gain.setTargetAtTime(0.06 + r * 0.06 + throttle * 0.03, t, 0.1);
}

export function tyreScreech(amount) {
  if (!engine.tyreGain) return;
  engine.tyreGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.12), ctx.currentTime, 0.05);
}

// ---------------------------------------------------------------- music
const SCALE = [146.83, 164.81, 174.61, 196.0, 220.0, 233.08, 261.63, 293.66]; // D minor
const CHORDS = [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1], [2, 4, 6]];
let tension = 0;
export function setMusicTension(v) { tension = Math.max(0, Math.min(1, v)); }

function pad(freq, start, dur, vol) {
  const o1 = ctx.createOscillator(); const o2 = ctx.createOscillator();
  o1.type = "triangle"; o2.type = "sawtooth";
  o1.frequency.value = freq; o2.frequency.value = freq * 1.004;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700 + tension * 900;
  const g = ctx.createGain();
  o1.connect(lp); o2.connect(lp); lp.connect(g).connect(bus.music);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o1.start(start); o2.start(start); o1.stop(start + dur + 0.1); o2.stop(start + dur + 0.1);
}

export function startMusic() {
  if (!ctx || musicTimer) return;
  let last = -1;
  const phrase = () => {
    const t = ctx.currentTime + 0.05;
    let idx;
    do { idx = Math.floor(Math.random() * CHORDS.length); } while (idx === last);
    last = idx;
    const dur = 5 + Math.random() * 4;
    for (const n of CHORDS[idx]) pad(SCALE[n] / 2, t, dur, 0.035);
    // Occasional high motif, more frequent as tension rises
    if (Math.random() < 0.35 + tension * 0.4) {
      const n = CHORDS[idx][Math.floor(Math.random() * 3)];
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "sine"; o.frequency.value = SCALE[n] * 2;
      o.connect(g).connect(bus.music);
      const s = t + 1 + Math.random() * 2;
      env(g, s, 0.025, 0.3, 1.8);
      o.start(s); o.stop(s + 2.2);
    }
    // Tension pulse under high fear
    if (tension > 0.5) {
      for (let i = 0; i < 4; i++) {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.type = "sine"; o.frequency.value = 55;
        o.connect(g).connect(bus.music);
        env(g, t + i * 0.75, 0.08 * tension, 0.02, 0.4);
        o.start(t + i * 0.75); o.stop(t + i * 0.75 + 0.5);
      }
    }
    // Irregular spacing (with silence) avoids an obvious loop.
    musicTimer = setTimeout(phrase, (dur * 0.8 + Math.random() * 3) * 1000);
  };
  phrase();
}

// ---------------------------------------------------------------- menus / pause
/** Ambience drops to 25% while a menu is open (pause, title, settings). */
export function setMenuDuck(on) {
  if (!ctx || !bus.duck) return;
  bus.duck.gain.setTargetAtTime(on ? 0.25 : 1, ctx.currentTime, 0.15);
}

const rnd = (a, b) => a + Math.random() * (b - a);

function tone(f0, f1, dur, type, peak, when = 0, dest = bus.sfx) {
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(g).connect(dest); env(g, t, peak, 0.005, dur); o.start(t); o.stop(t + dur + 0.05);
}

function noiseBurst(freq, q, dur, peak, when = 0, type = "bandpass") {
  const t = ctx.currentTime + when;
  const s = noiseSource(false); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(g).connect(bus.sfx); env(g, t, peak, 0.004, dur); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

export function uiClick() { if (!ctx) return; tone(rnd(900, 1000), 600, 0.05, "triangle", 0.05); }

/** Candy wrapper crinkle plus a small chime, randomized so repeats differ. */
export function candy() {
  if (!ctx) return;
  for (let i = 0; i < 4; i++) noiseBurst(rnd(3500, 6500), 4, 0.03, 0.05, i * rnd(0.015, 0.03));
  const base = [659.3, 784, 880, 987.8][Math.floor(Math.random() * 4)];
  tone(base, base, 0.22, "sine", 0.07, 0.05); tone(base * 1.5, base * 1.5, 0.3, "sine", 0.04, 0.11);
}

export function bombThrow() {
  if (!ctx) return;
  const t = ctx.currentTime; const s = noiseSource(false); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  f.type = "bandpass"; f.Q.value = 2; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2200, t + 0.25);
  s.connect(f).connect(g).connect(bus.sfx); env(g, t, 0.12, 0.05, 0.25); s.start(t, Math.random()); s.stop(t + 0.35);
}

/** Candy bomb burst: soft thump, sugary crackle and sparkle. */
export function bombBurst() {
  if (!ctx) return;
  tone(140, 45, 0.35, "sine", 0.3);
  noiseBurst(900, 0.8, 0.3, 0.18, 0, "lowpass");
  for (let i = 0; i < 6; i++) tone(rnd(1800, 3200), rnd(1400, 2400), 0.08, "triangle", 0.025, 0.05 + i * rnd(0.03, 0.06));
}

/** No-Face stunned: descending shimmer and a hollow moan. */
export function stun() {
  if (!ctx) return;
  [1318, 1174, 987.8, 880].forEach((f, i) => tone(f, f * 0.97, 0.25, "sine", 0.05, i * 0.07));
  const t = ctx.currentTime; const o = ctx.createOscillator(); const lp = ctx.createBiquadFilter(); const g = ctx.createGain();
  o.type = "sawtooth"; o.frequency.setValueAtTime(rnd(160, 190), t); o.frequency.exponentialRampToValueAtTime(70, t + 0.9);
  lp.type = "lowpass"; lp.frequency.value = 500; o.connect(lp).connect(g).connect(bus.sfx); env(g, t, 0.09, 0.1, 0.8); o.start(t); o.stop(t + 1);
}

export function purchase() { if (!ctx) return; tone(523.3, 523.3, 0.12, "triangle", 0.07); tone(784, 784, 0.25, "triangle", 0.06, 0.08); }

export function brake(amount = 1) { if (!ctx) return; noiseBurst(rnd(2400, 3000), 12, 0.25, 0.04 * amount); }

export function carDoor(open = true) { if (!ctx) return; noiseBurst(open ? 1200 : 700, 1.5, 0.08, 0.12); tone(open ? 220 : 120, 80, 0.1, "sine", 0.12, open ? 0 : 0.02); }

/** Campaign victory: a short minor-to-major cadence (D minor to D major). */
export function victory() {
  if (!ctx) return;
  [[293.7, 349.2, 440], [233.1, 293.7, 349.2], [261.6, 329.6, 392], [293.7, 370, 440, 587.3]].forEach((ch, i) =>
    ch.forEach(f => tone(f, f, i === 3 ? 2.2 : 0.55, "triangle", 0.05, i * 0.45, bus.music || bus.sfx)));
}

/** Occasional leaf rustles carried on gusts; called from updateAmbience. */
function leaves() { for (let i = 0; i < 8; i++) noiseBurst(rnd(2500, 5000), 3, rnd(0.03, 0.08), rnd(0.01, 0.03), i * rnd(0.03, 0.09)); }
