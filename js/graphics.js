// Graphics quality presets. Chosen once at startup (renderer antialiasing
// cannot change at runtime); switching saves the choice and reloads.
export const GRAPHICS_PRESETS = {
  low:    { label: "Low",    pixelRatio: 1.0,  antialias: false, shadows: false, shadowMapSize: 512,  bloom: false, lampLights: false, extraLights: 0, renderScale: 0.75 },
  medium: { label: "Medium", pixelRatio: 1.0,  antialias: false, shadows: true,  shadowMapSize: 1024, bloom: true,  lampLights: false, extraLights: 3, renderScale: 0.85 },
  high:   { label: "High",   pixelRatio: 1.5,  antialias: true,  shadows: true,  shadowMapSize: 2048, bloom: true,  lampLights: true,  extraLights: Infinity, renderScale: 1 }
};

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
