# Chase's Halloween Heat Realism: handoff and continuation checkpoint

## In-progress controller work (2026-12-27)
- Branch `feature/controller-readiness` contains controller changes and a physical test checklist in `docs/CONTROLLER_ACCEPTANCE.md`. They are not released or physically accepted.
- The original smoke suite passed with the initial changes. The expanded suite initially failed intermittently; its synthetic button helper now waits for the game to poll each press and release, and the complete smoke suite passed once after that adjustment. Synthetic Gamepad API input cannot prove hardware acceptance. Repeat focused testing of driving triggers, camera, reconnection and device switching before release.
- On 2026-12-27 the expanded smoke suite passed again. A subsequent isolated Edge keyboard walkthrough failed: the first leg timed out after 91.4 seconds with zero metres recorded and only two screencast frames. This run is not acceptance evidence. The isolated Edge window was launched hidden; investigate rendering and input delivery before rerunning. Output is in `private/controller-evidence/walkthrough/`. Driving regression was not run.
- Continuation: both CDP scripts now select the local game URL rather than the first browser page; a headless isolated Edge session otherwise targeted a first-run sync dialog. The planner-assisted keyboard walkthrough passed all five missions in 50 s and 291 m with captured audio and 2,618 frames; `private/controller-evidence/walkthrough-headless-fixed/report.json`. The keyboard driving route passed seven destinations, entered and exited with a clear exit, in 89.5 s; `private/controller-evidence/drive-headless-fixed/report.json`. Driving uses harness placement at the car, extended time and a stunned pursuer. These headless runs are automated input, not human or physical-controller acceptance, and are not HP graphics benchmarks.
- Expanded smoke passed including synthetic controller vehicle entry, RT acceleration, LT braking and exit. Controller work and test updates were pushed as `da9823f`; physical pad and human acceptance are pending. Captured MP4 drafts used average FPS and `-shortest`, which truncates the recording; do not treat them as complete synchronized evidence. Keep the source frames, timestamps and audio for a corrected mux and playback review.
- Creator attribution is on separate `feature/creator-branding` (`0008644`), pushed but not merged or deployed. Smoke and desktop/mobile title/About checks passed; screenshot review found and fixed a clipped 720p title button. Studio link and QR await CheetahCloud confirmation. Windows/Android packaging and Medium/High optimization are not done. Android SDK, Android Studio, Java and Gradle were not found in the checked paths on the HP.
- 2026-12-28: branding PR #25 passed CI and squash-merged to `506fbcb8d96a4950f747e77fdfece060f14326e1`; Pages run 52288031039 succeeded and live HTML includes the attribution and About section with that version stamp. Live interactive verification remains pending. Studio link and QR still await confirmation. The failed no-shortcuts driving test is in `private/controller-evidence/drive-no-assists-20261228/`: Chase walked to and entered the car, reached five destinations, got stuck near the beacon, and the mission timer expired. It is not acceptance. The updated script no longer teleports or alters the timer or pursuer. Frame timestamps and audio start are now recorded for new captures; older captures lack a precise audio start, so exact sync cannot be established from their data alone.
- Live Pages interaction was subsequently checked in headless Chromium: About opened, Back returned to title, New Game started, Chase loaded, and no page errors were reported. The new failed driving capture was muxed from sorted timestamped frames with the recorded audio-start offset; 126.579 s and monotonic video packet DTS were verified, and sparse frames show the car trapped alongside buildings before timeout. Audio synchronization has not been verified by listening. Previous recordings lack an audio start timestamp; their synchronization remains unresolved. `tests/mux-capture.py` refuses to guess it. The latest driving test changes and mux helper remain development work, not production acceptance. Android build-machine coordination requested on CheetahCloud PR #49.
- Production remains at the prior checkpoint. Do not merge these changes until the required checks, real-input walkthrough and driving regressions pass. Performance, packaging, branding, character approval and hosting remain open.
- Personalized character: isolated worktree `private/chase-integration` on `feature/chase-integration-private` holds the delivered GLBs in its ignored `private/candidate/` directory. Source hashes matched. Mesh-only Blender measurement confirmed 1.799575 m; an unskinned helper caused the prior larger bound. Hero Blink and Smile have no varying channels or morph-weight channels. Findings were posted to GLB_FACTORY issue #32. AGY owns corrections and optimization; await the revised export and owner likeness approval, then apply `docs/CHARACTER_ACCEPTANCE.md` in the integration worktree. Game config targets 3.1 game units and hides the character while driving; these need integration validation.

Recorded on 2026-12-27 by the Perplexity Computer session (owner register entry HP-12).

## Where everything is
| Item | Value |
|---|---|
| Repository | https://github.com/DaCameraGirl/Chases_Halloween_Heat_Realism (public, default branch `main`, protected) |
| Local checkout | `C:\Users\enter\Chases_Halloween_Heat_Realism` (HP AIO, Windows, PowerShell 5.1) |
| Production URL | https://dacameragirl.github.io/Chases_Halloween_Heat_Realism/ (GitHub Pages) |
| Production commit | See "Production checkpoint" in AGENTS.md. The last gameplay commit is `2f6a63c` (v1.2, PR #23). |
| Version | v1.2 (gameplay). Module URLs are stamped `?v=<sha>` at deploy. |
| Evidence | `C:\Users\enter\HalloweenHeat_Evidence` |
| Backups | `C:\Users\enter\HalloweenHeat_Backups\<date>\` (git bundle, source zip, evidence, SHA256SUMS.txt) |
| Private references | `C:\Users\enter\Private_Chase_References`. Never commit, deploy or show these. |
| Blender | `C:\Program Files\Blender Foundation\Blender 5.1\blender.exe` |
| Owner register | `DaCameraGirl/CheetahCloud-CICD`, file `docs/AI-Project-Ownership-and-Merge-Register.md`, entry HP-12 |

This is the realism-first Three.js game. It is not Chases_GTA_23, the cartoon Parody Haunt, the After Dark preview or the Godot prototype.

## Merged pull requests (this program)
- #18: audio engine and driving fixes.
- #19: audio effects and the reachability smoke test.
- #20: vehicle collision, No-Face balance and the drive test.
- #21: visual reconstruction (Blender city kit).
- #22: gameplay v1.2, covering collision, navigation, camera, pursuit and HUD.
- #23: sliding car collision, doorway car barriers and drive-test fixes.
- The handoff PR that adds this document.

Outstanding:
- CheetahCloud-CICD PR #49 is the HP-12 register update and hostname request. It is waiting on the maintainer, HP-08; do not self-merge it.
- GLB_FACTORY issue #32 is the character interface contract.
- The `docs/quality-standards` draft PR #26 belongs to the GLB Factory repo.

## Commands
```powershell
# Serve locally (any static server works; there is no build step)
cd C:\Users\enter\Chases_Halloween_Heat_Realism
python -m http.server 8765        # or: npx http-server -p 8765
# Open: http://localhost:8765/index.html?dev&quality=low
# ?dev turns on the QA harness window.__hh and the developer readouts. ?quality=low|medium|high sets the preset.

# Syntax check (same as CI)
Get-ChildItem js\*.js, tests\*.mjs | % { Copy-Item $_ $env:TEMP\chk.mjs -Force; node --check $env:TEMP\chk.mjs }

# CI smoke test (Playwright, run by CI on every PR)
npm i --no-save playwright@1.49.1; npx playwright install chromium; node tests/smoke.mjs

# Real-input tests (local HP only, isolated Edge profile, CDP port 9334)
#   Launch Edge with --user-data-dir=$env:TEMP\hhtest_<tag> --remote-debugging-port=9334 --app=<url>
node tests/walkthrough.mjs 9334 <outDir>   # keyboard five-mission campaign, screencast and audio.webm
node tests/drive.mjs 9334 <outDir>         # keyboard driving to every destination
#   Afterwards, close only the Edge processes whose command line contains your hhtest_<tag> profile.
#   Mux the frames and audio.webm with ffmpeg into an MP4 (see AGENTS.md).

# City kit regeneration (one Blender job at a time, 7 GB RAM)
& "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --factory-startup -P tools/blender/build_<vehicles|buildings|nature_props|textures>.py -- assets/models/city
```

Deployment:
1. Branch from `main`, open a PR and wait for the required `test` check.
2. Squash-merge. The "Deploy static content to Pages" workflow publishes `main`, excluding `tools/` and all photos.
3. Verify the live site (for example, check that `js/main.js` contains the new code and boots with `?dev` without errors).
4. Never force-push, bypass protection, or use Vercel or Netlify.

## Rollback
1. `git revert <bad merge sha>` on a branch, open a PR, merge after `test` passes, and Pages redeploys. Never rewrite history.
2. Emergency fallback: in GitHub, Actions › "Deploy static content to Pages" › re-run the job of the last good commit. The current good commit is `2f6a63c`, Pages run 52170744862.
3. For a full local restore: `git clone C:\Users\enter\HalloweenHeat_Backups\<date>\repo.bundle restored`.

## Architecture (v1.2)
| System | Where | Notes |
|---|---|---|
| Collision | `js/physics.js` | `SolidIndex`: 4 m spatial hash of axis-aligned solids from `world.solids`. Car solids are dynamic. `moveCircle`: substepped circle movement with push-out, which gives wall sliding and corner escape. Flags: `walkable`, `carOnly` (doorway barriers that stop only vehicles), `noCamera`, `maxY` (low objects). |
| Chase movement | `js/main.js`, on-foot block in the vehicle/player update | Radius 0.42. Speed 4.8 walk, 6.8 sprint (more with Sprint Boost). The facing is smoothed. `chase.currentSpeed` is the displacement achieved divided by dt, and it drives Walk and Run (`js/character.js`). With no input he is only pushed out of overlaps; there is no auto-steering. |
| Vehicles | `carSlide()` in `main.js` | Three heading-aligned circles of r 1.0 (nose, centre and tail) with push-out. Speed loss depends on how square-on the impact is. `animateCarRig` handles wheels, steering, pitch and roll. |
| Navigation | `NavGrid` in `physics.js` | 0.5 m grid, agent radius 0.45, 8-way A*, string-pull smoothing, `lineFree` for line of sight. It is rebuilt when the solid count changes. |
| Guidance | `updateGuidance()`, `drawMinimap()` | The route to `currentMissionZone()` is replanned every 0.4 s. It drives 18 ground breadcrumbs, the HUD arrow and distance, the objective light beam, and the camera-up circular minimap (roads from `world.roadLayout`, buildings, cars, No-Face, route and objective). |
| Camera | `updateCamera()` | On foot: over-the-shoulder at `settings.camDistance` (2.5 to 9, wheel or R3), with pointer-lock mouse and the right stick. A `segmentHit` plus `cameraObstructionT` ray snaps in quickly and eases out slowly, with a minimum of 1.1 and a lift when close. It auto-recentres after 2.2 s idle. Driving: heading look-ahead and reverse framing. `resetCamera()` runs on restart. |
| Pursuit | `updateNoFaceAI()` | Line of sight means he walks straight at Chase; otherwise he follows an A* path replanned every 0.5 s. Speed is 2.5 to 3.9 depending on fear, plus a bonus during the escape mission, minus up to 18% near lamps. A hit every 2.2 s does 12 damage (17 when panicked), then he recoils for 1 s. He does no damage inside the Safehouse or while the car is above 2 m/s, and ramming him above 5 m/s stuns him. He loses the trail when out of sight beyond 22 m, for up to 14 s. The lightning ambush only lands at a tree 18 to 40 m from Chase. States: hunting, searching, close, lost, safe, stunned. |
| Missions | `currentMissionZone()`, `triggerInteraction()` | Costume Crypt (-33,-17.5) › Hearse Garage (33,-18.5, hotwire for keys) › Hex Market ward (-2,-34.5) › Ritual Beacon (26,0) › escape to the Safehouse (-18,32.5). Shops are entered through their 3.2 m +Z storefront, and objectives sit inside the interior. `resetGame()` resets Chase, No-Face (including path and trail), cars, candies, the camera and the story flags. |
| HUD | `index.html`, `css/styles.css` | Objective card, vitals, pursuit and inventory chips, minimap, guide arrow, and a contextual prompt (E for zones, F for cars). Tab shows details, Alt+Enter or the pause menu toggles fullscreen, and the Controls screen covers keyboard and gamepad. |
| Character | `js/character.js` | The GLB is loaded and sized from its skeleton. The contract is in `docs/CHARACTER_INTERFACE.md`. |

## Verified evidence (`C:\Users\enter\HalloweenHeat_Evidence`)
- `campaign_v1.2_gameplay_2026-12-27_low.mp4`: about 64 s, H.264 with AAC audio. It shows a keyboard-only campaign covering all 5 missions (352 m walked, 61 s of play).
- `campaign_v1.2_report.json`: per-leg results for that run.
- `drive_v1.2.log`: keyboard drive test, 7 of 7 destinations, 6 to 10 s per leg. `drive5`, `drive6` and `drive7.log` are earlier diagnostic runs that show the traps which were then fixed.
- `pursuit_v1.2.log`:
  - Before the balance fix: a stationary Chase went from 88 to 0 HP in 12 s beside No-Face.
  - Final run: 88 to 65 HP over 12 s.
  - Safehouse: no damage.
  - Fail and restart reset everything.
- `production_deployment_2f6a63c.json` and `production_live_2f6a63c_spawn.jpg`: the live verification.
- Older campaign recordings from v1.0 and v1.1 are kept for history.

## Known limitations and outstanding acceptance
1. **Physical controller acceptance:** not done. Gamepad code exists (standard mapping, with stick deadzone 0.18) but no physical pad has been tested. Test it on the HP with an Xbox-compatible pad covering movement, camera, sprint, interact, vehicle, bombs and menus.
2. **Personalized Chase GLB:** AGY now owns sculpting. Coordinate only through `docs/CHARACTER_INTERFACE.md` and GLB_FACTORY issue #32.
   - The model needs full rigging, animations, expressions, textures and correct scale.
   - Do not replace the current playable character until Angela visually approves the likeness and integration testing passes (smoke, walkthrough, drive, and foot-sliding checks).
3. **Custom hostname:** `chaseshalloweenheat.compassultra.com` on CheetahCloud. It is waiting on HP-08 through CheetahCloud-CICD PR #49. Keep GitHub Pages until the replacement passes acceptance.
4. **Windows installer:** not started. The plan is a PWA install plus an Electron wrapper; signing accounts belong to Angela.
5. **Android packaging:** not started. The plan is Capacitor, with no store submission without Angela's approval.
6. **iOS packaging (future):** Capacitor through the production iMac's supported Xcode only. Do not install unsupported Xcode or disrupt that machine.
7. **Creator branding and studio QR code:** credits and the title screen should use the official attribution below. Add a QR code to https://dacameragirlstudios.com only after the site is publicly live and verified.
8. **Performance:** the HP at 1080p runs Low at about 40 to 44 fps and Medium at about 26 fps. Medium and High need optimization before they can be called production-ready on low-end hardware.
9. **Bot tests** are keyboard-driven but steered by a planner through the harness. They are not a substitute for a human play session.

Official creator attribution:

> Angela Hudson Nelson
> Founder & Creator
> DaCameraGirl Studios
> https://dacameragirlstudios.com

## Exact continuation steps for the next agent
1. Read `AGENTS.md` and this file. `cd C:\Users\enter\Chases_Halloween_Heat_Realism; git fetch; git status`. You should be on `main` with a clean tree at the production checkpoint.
2. Serve locally and smoke-check with `?dev&quality=low`.
3. Pick one milestone in this order:
   1. Physical controller acceptance.
   2. Creator branding in Credits and Title (without the QR code until the site is live).
   3. Windows PWA and Electron packaging.
   4. Android Capacitor packaging.
   5. Hostname, once HP-08 provisions it.
   6. The Chase GLB, once AGY delivers and Angela approves it.
4. For each milestone: branch, implement, run the syntax check, smoke test, walkthrough and drive test, open a PR, merge after `test` passes, verify live, and update `docs/RELEASE_NOTES.md`, `AGENTS.md` and the HP-12 register entry.
5. Never publish private photos, force-push, change repository visibility, use other hosting, or submit to stores without authorization.

## Local WIP route checkpoint (2026-12-28)
- `tests/drive.mjs` now rejects unreachable grid paths and searches reachable parking cells within the destination arrival area. It reports obstructions and retries after refreshing solids; pedestrian planning uses smaller clearance. This is not acceptance-ready.
- `private/controller-evidence/drive-route-ped-20261228/report.json`: entered and exited vehicle, but no route was found from approximately (-9.75, 14.77) to the Safehouse and the run failed at the first destination. Investigate whether the inflated grid encloses the initial car position and implement a safe recovery; do not interpret this as proof of a gameplay collision defect. The Beacon approach and all-destination acceptance remain untested by this revision.
- The V5 delivery described by the owner has not been located or verified here. Preserve the existing production character and coordinate via issue #32.
