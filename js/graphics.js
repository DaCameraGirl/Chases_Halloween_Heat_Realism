// Graphics quality presets. Chosen once at startup (renderer antialiasing
// cannot change at runtime); switching saves the choice and reloads.
// activeLights: how many point/spot lights are lit at once (the nearest ones).
// shadowHz: how often the moon shadow map is redrawn. bloomScale: bloom resolution.
// minScale: adaptive resolution may drop to this share of the chosen resolution while
// frames are slow, and climbs back when there is headroom.
// Canvas antialiasing stays off: the scene is drawn through the post-processing
// chain, where it costs memory bandwidth without smoothing anything.
export const GRAPHICS_PRESETS = {
  low:    { label: "Low",    pixelRatio: 1.0,  antialias: false, shadows: false, shadowMapSize: 512,  bloom: false, lampLights: false, extraLights: 0, renderScale: 0.75 },
  medium: { label: "Medium", pixelRatio: 1.0,  antialias: false, shadows: true,  shadowMapSize: 1024, bloom: true,  lampLights: false, extraLights: 3, renderScale: 0.85, shadowHz: 15, bloomScale: 0.5, minScale: 0.7 },
  high:   { label: "High",   pixelRatio: 1.5,  antialias: false, shadows: true,  shadowMapSize: 2048, bloom: true,  lampLights: true,  extraLights: Infinity, renderScale: 1, shadowHz: 24, bloomScale: 0.5, activeLights: { point: 6, spot: 2 }, minScale: 0.6 }
};

/** Adaptive resolution step. avgMs is the mean frame time over the last window. The gap
 *  between the two thresholds is wide enough that one step cannot trigger the opposite one. */
export function nextAdaptiveScale(scale, avgMs, minScale) {
  if (avgMs > 35) return Math.max(minScale, scale * 0.9);
  if (avgMs < 22) return Math.min(1, scale * 1.06);
  return scale;
}

const STORAGE_KEY = "hh.graphics";

export function getGraphicsPresetName() {
  const fromUrl = new URLSearchParams(location.search).get("quality");
  if (fromUrl && GRAPHICS_PRESETS[fromUrl]) return fromUrl;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && GRAPHICS_PRESETS[saved]) return saved;
  } catch { /* storage unavailable */ }
  // Phones and small screens start on Low; everything else on Medium.
  const small = Math.min(screen.width, screen.height) < 700 || /Android|iPhone|iPad/i.test(navigator.userAgent);
  return small ? "low" : "medium";
}

export function setGraphicsPresetName(name) {
  if (!GRAPHICS_PRESETS[name]) return;
  try { localStorage.setItem(STORAGE_KEY, name); } catch { /* ignore */ }
}
