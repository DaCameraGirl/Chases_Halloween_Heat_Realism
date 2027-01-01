// World units per real metre for the approved Chase model.
export const UNITS_PER_METRE = 3.1 / 1.8;
export const CLIP_SPEED = Object.freeze({ Walk: 1.4, Run: 3.5 });

// Keep walking below the walk/run transition while preserving a distinct sprint.
export function movementSpeed(sprinting, boosted = false) {
  return sprinting ? (boosted ? 7.0 : 6.0) : (boosted ? 3.7 : 3.05);
}

export function locomotionForSpeed(worldSpeed, unitsPerMetre = UNITS_PER_METRE) {
  if (!Number.isFinite(worldSpeed) || worldSpeed <= 0.05 || !(unitsPerMetre > 0)) {
    return { clip: 'Idle', timeScale: 1 };
  }
  const metres = worldSpeed / unitsPerMetre;
  const clip = metres < 2.3 ? 'Walk' : 'Run';
  return { clip, timeScale: Math.min(1.8, Math.max(0.6, metres / CLIP_SPEED[clip])) };
}

// The upper arms counter the corresponding thigh, with a small relaxed outward angle.
export function armGaitTarget(thighPitch, side, running) {
  const pitch = Math.max(-0.65, Math.min(0.65, -thighPitch * (running ? 0.85 : 0.65)));
  return { x: pitch, y: 0, z: side === 'Left' ? 0.07 : -0.07, elbow: running ? -0.7 : -0.2 };
}
