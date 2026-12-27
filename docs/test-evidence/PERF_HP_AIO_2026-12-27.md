# Performance: HP AIO baseline (2026-12-27)

Hardware: AMD Ryzen 3 7320U with Radeon integrated graphics, 7.3 GB RAM, 1920x1080 at 60 Hz.
Browser: Microsoft Edge (Chromium), WebGL2 through ANGLE D3D11. Windowed app mode with background and occlusion throttling disabled. The numbers come from a 10 s requestAnimationFrame sample at the spawn point.

| Build | Preset | Avg FPS | p95 frame | p99 frame | Load | JS heap |
|---|---|---|---|---|---|---|
| Before presets (live, 773e734) | n/a | 6.3 | 200 ms | 583 ms | 11.2 s | 20 MB |
| Presets | Medium | 11.8 to 12.1 | 100 to 132 ms | 193 to 350 ms | 3.3 to 3.9 s | 17 MB |
| Presets | Low | 17.9 to 20.1 | 67 to 96 ms | 219 to 234 ms | 2.7 to 3.4 s | 16 to 24 MB |

## Findings
- CPU profile (Low): the main thread was about 76% idle, so the GPU is the bottleneck.
- Removed per-lamp point-light cube shadows. Before, 8 lamps x 6 faces meant 48 extra shadow passes every frame.
- Transparent glow and particle meshes no longer cast shadows.
- On this iGPU, replacing the lamp point lights with decals barely changed Medium.

## Next optimisation targets
- Draw-call batching or instancing for the repeated props.
- Overdraw from the large transparent light cones.
- Half-resolution bloom.
- Per-frame geometry allocation in the cauldron smoke.

## Caveat
This machine is entry-level. These results are not production acceptance. High-preset acceptance still needs THE BEAST.
