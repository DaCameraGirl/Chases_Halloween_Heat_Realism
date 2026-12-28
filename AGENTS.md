# AGENTS.md: Chase's Halloween Heat Realism

Read this before changing the repository.

## Identity
- This is Angela's **confirmed Chase game**: a realism-first Three.js (r160) browser game.
- It is not Chases_GTA_23 (paused, separate Godot project), the cartoon Parody Haunt, the After Dark preview, or the original Godot prototype. Do not import their characters, storylines or code.
- Owner register entry: **HP-12** in `DaCameraGirl/CheetahCloud-CICD/docs/AI-Project-Ownership-and-Merge-Register.md`.

## Privacy (hard rules)
- Chase's private reference photos must never be committed, deployed or shown.
  - Originals are kept only on the HP AIO in `C:\Users\enter\Private_Chase_References`.
  - The GLB Factory handoff lives in the git-ignored `private/`.
- Three guards enforce this: `.gitignore`, the Pages build (which excludes image files and fails on any `IMG_*`), and the CI privacy check. Keep all three.
- Angela authorized publishing the finished `assets/models/chase.glb` only.

## Layout
| Path | Purpose |
|---|---|
| `index.html`, `css/styles.css` | Page, HUD, menus, touch controls |
| `js/main.js` | Game loop, input, missions, camera, audio, saves and menus wiring |
| `js/world.js` | World generation (streets, buildings, lamps, zones, cars, candies) |
| `js/cityAssets.js` | Loads the Blender city kit and makes shared-geometry instances (tinting, wheel rigs) |
| `tools/blender/` | City kit generators (vehicles, buildings, nature and props, textures) and a preview renderer. Not deployed. |
| `assets/models/city/`, `assets/textures/city/` | Generated kit (GLB and WebP). Regenerate, don't hand-edit. |
| `js/physics.js` | Collision (swept circle and sliding), camera ray test and A* navigation grid. Independent of meshes. |
| `js/character.js` | Chase GLB loading, skeleton-based sizing, animation controller; No-Face |
| `js/graphics.js` | Low, Medium and High presets |
| `js/save.js` | Versioned, checksummed saves with backup and recovery |
| `tests/smoke.mjs` | Playwright regression test (CI) |
| `docs/` | Pipeline notes, acceptance register, performance evidence, release notes, licenses |

## Workflow
1. Branch from `main` (`feature/*`, `fix/*`, `perf/*`).
2. `main` is protected:
   - The `test` CI check must pass before merging, and admins are included.
   - No force pushes. Never bypass this.
3. Before pushing, run `node --check` on changed modules. CI runs the syntax check, the privacy guard and `tests/smoke.mjs`.
4. Squash-merge through a PR, then wait for "Deploy static content to Pages" and verify the live site.
5. Deploys stamp the commit SHA into module URLs (`?v=`), so no manual cache-busting is needed.
6. Update `docs/RELEASE_NOTES.md` and `docs/ACCEPTANCE_REGISTER.md` for each milestone.

## Testing notes
- `?dev` enables the QA harness (`window.__hh`), the developer readouts and the review camera (C). It never appears in normal play.
- `?quality=low|medium|high` overrides the saved preset.
- HP AIO performance runs must use an isolated Edge profile, and only that profile's processes may be closed afterwards. Never close Angela's own Edge windows or other sessions' apps.
- Teleporting through the harness tests logic only. Player walkthroughs must actually navigate.

## Visual pipeline
- Regenerate the assets with Blender 5.1 on the HP AIO, one job at a time to fit in 7 GB of RAM: `blender -b --factory-startup -P tools/blender/build_<kind>.py -- assets/models/city`.
- Review renders before integrating: `tools/blender/preview.py -- <glb> <out.png> [tint] [dist] [--grid]`.
- Building footprints in `build_buildings.py` must match `createHouse` in `world.js`. Collision comes from `world.js`, not from the GLB.
- Material names matter:
  - `Paint` and `Siding` are tinted per instance.
  - `Leaves*` materials are alpha-tested.
  - `Body`, `Building_*`, `tree_*`, `lamp` and `utility_pole` cast shadows.
- Smoke-test invariants:
  - `__hh.cityKit()` must be true.
  - Every mission destination must be reachable on foot (r 0.5) and by car (r 1.2).

## Real-play tests (local, HP AIO)
- `tests/walkthrough.mjs`: a keyboard-only five-mission campaign, with a screencast and in-game audio capture.
- `tests/drive.mjs`: keyboard-only driving to every destination.
- Run both through an isolated Edge profile on a CDP port. Mux the frames and `audio.webm` with ffmpeg.
- Store evidence in `C:\Users\enter\HalloweenHeat_Evidence`.

## Hosting
- Current: GitHub Pages (keep it until the replacement passes acceptance).
- Planned: `chaseshalloweenheat.compassultra.com` on existing CheetahCloud infrastructure, coordinated with the CheetahCloud-CICD maintainer (HP-08). No Vercel or Netlify.

## Checkpoint (2026-12-27, v1.2 gameplay)
- The movement, navigation, camera, pursuit and HUD rewrite is described in docs/RELEASE_NOTES.md. The character contract is in docs/CHARACTER_INTERFACE.md.
- Verified locally:
  - The keyboard walkthrough completed all 5 missions (288 m, 48.5 s, no stuck legs).
  - The pursuit check covered reaching Chase around buildings, the Safehouse immunity, and the fail and restart reset.
- Not yet verified with a physical controller. Gamepad support is code-level only.

## Production checkpoint (2026-12-27 handoff)
- Last gameplay build: `2f6a63c` (v1.2, PRs #22 and #23), verified live. The handoff docs PR merges on top of it, with docs only.
- Read `HALLOWEEN-HEAT-HANDOFF.md` for the architecture, commands, rollback and continuation steps.
- Backups are in `C:\Users\enter\HalloweenHeat_Backups\<date>\` with `SHA256SUMS.txt`. Evidence is in `C:\Users\enter\HalloweenHeat_Evidence`.
- The Chase sculpt is now AGY's work. Coordinate only through `docs/CHARACTER_INTERFACE.md` and GLB_FACTORY issue #32.
  - Keep the current playable character until Angela visually approves the new likeness and integration tests pass.
- Official attribution: Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios, https://dacameragirlstudios.com. Add the studio QR code only once that site is publicly live and verified.
- Remaining work:
  - Physical controller acceptance.
  - Chase GLB integration.
  - Hostname via HP-08 (CheetahCloud-CICD PR #49).
  - Windows installer.
  - Android packaging.
  - Future iOS packaging.
  - Branding and QR code.

## Local continuation in progress
- `feature/controller-readiness` carries controller work. See `HALLOWEEN-HEAT-HANDOFF.md` for its test status. It is not yet a production checkpoint; physical controller acceptance and full gameplay regressions remain outstanding.
- `feature/chase-integration-private` has an isolated worktree under ignored `private/chase-integration`; candidate GLBs are private and must not be published before owner approval and gameplay acceptance.
- Branding PR #25 merged as `506fbcb8d96a4950f747e77fdfece060f14326e1`; Pages deploy succeeded and live About, Back and New Game interactions were checked. See handoff for current controller acceptance failures and remaining deployment checks.
