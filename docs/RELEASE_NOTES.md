# Release notes

## Candidate: grounded walking and arm swing
- Select walking for normal movement and running for sprinting, using speeds calibrated to the model scale.
- Counter-swing the upper arms against the thighs and keep elbows relaxed during locomotion.
- Verify cadence and arm targets with unit tests. Review the gait in a real player walkthrough before release.

## 2026-12-29: Chase V6.1b Character Integration, Visible Driver & Lighting/HUD Polish
- Integrated approved Chase V6.1b Gameplay GLB (`56,729` raw glTF tris, `17.83 MB`, 41 exact bones, 21 clips, 21 facial expressions, relaxed `Idle`/`Wave` arms, seamless rolled ribbed cuffs, full blink closure, `1.80 m` height). Prior `chase.v2` remains backed up locally for rollback.
- Vehicles now keep Chase visible inside the cabin at real-world scale (`1.8 / 3.1`) behind semi-transparent windows, with a steering wheel aligned to the 10-and-2 grip (`WHEEL_CENTER (0, 0.89, 0.44)`, `r = 0.175 m`, `22°` tilt).
- Wired all 7 vehicle clips in `js/character.js` (`DriveIdle`, `SteerLeft`, `SteerRight`, `DriveReverseLook`, `PassengerIdle`, `EnterVehicleDriver`, `ExitVehicleDriver`).
- Calibrated Medium/High lighting and `UnrealBloomPass` (`threshold: 1.28`, `strength: 0.18`) to remove bright white halos on drawstrings, sneakers, skin highlights, and painted trim.
- Raised Hearse Garage doorway awning (`scale.y = 1.24`, XZ collision unchanged), honored `chase.config.json` `receiveShadow: false` on Chase, and lifted `#toast` cleanly above `#promptCard` (`bottom: calc(18% + 62px)`).
- Verified with 0 console/page errors on Medium & High, plus unassisted 5-mission `walkthrough` (`63.8 s`, HP `100`, `57 s` left) and 7-destination `drive` (`69.8 s`, `7/7`, `exitClear: true`) regressions.

## Creator attribution candidate (not released)
- Adds Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios to the title, About, Credits and page metadata. The studio link and QR code remain pending confirmation that the website is publicly available.

## 2026-12-27: Movement, navigation, camera, pursuit and HUD (v1.2)
### Movement and collision
- New `js/physics.js` adds a spatial hash, swept circle movement with wall sliding and corner push-out, a camera ray test and a 0.5 m navigation grid with A* and path smoothing.
- Chase now slides along walls and corners instead of locking up against them.
- His walk and run animation follows the speed he actually achieves, so blocked input plays idle rather than running in place.
### Navigation and guidance
- Each objective is marked by an A* route that updates every 0.4 s:
  - glowing breadcrumbs on the ground;
  - an orange arrow with the remaining distance;
  - a dashed line on the new camera-up circular minimap, which also shows roads, buildings, cars, No-Face and the objective;
  - a light beam over the objective.
- Contextual prompts: E for zone actions (including "hotwire the hearse" during the garage mission), and F to get in or out of cars.
### Camera
- Over-the-shoulder follow camera:
  - Pointer-lock mouse look and right-stick orbit.
  - Mouse wheel or R3 sets the distance (2.5 to 9 m).
  - Ray-tested collision that snaps in fast and eases out slowly.
  - Lifts over Chase's head when close.
  - Auto-recentres behind him after 2.2 s without camera input.
- Separate driving camera with heading look-ahead and reverse framing.
### Pursuit
- No-Face pathfinds around buildings, and his knockbacks respect walls.
- He recoils for 1 s after each hit, and his hit interval is 2.2 s.
- Escape:
  - Inside the Safehouse he cannot hurt Chase.
  - Breaking line of sight at more than 22 m makes him lose the trail for up to 14 s.
- His lightning ambush only lands at a tree 18 to 40 m away.
- Restart resets his path and trail state, along with the camera.
### Driving
- Cars now slide using three heading-aligned circles with push-out, so posts and corners deflect them instead of wedging them.
- Car-only barriers at shop doorways stop vehicles driving into interiors; Chase still walks in.
- A trash can that made a dead end beside the Hex Market was moved.
- The drive test replans every 2.5 s and counts parking at an indoor objective's entrance (9 m) as arrival. It reached 7/7 destinations in 6 to 10 s each.
### HUD
- Compact objective card, vitals (HP, stamina, fear), pursuit status chip and inventory chips.
- Details and stats moved to Tab.
- Fullscreen via Alt+Enter or the pause menu.
- Updated controls screen.

## 2026-12-27: Visual reconstruction (main 4044389, PRs 18 to 21)
### City kit (Blender, original)
- New asset pipeline in `tools/blender` (Blender 5.1, headless). The geometry is procedural and every texture is generated with numpy. No third-party assets are used.
- Vehicles: sedan, SUV and taxi (about 13,700 triangles each).
  - Lofted bodywork with wheel arches.
  - Treaded tyres, five-spoke rims, brake discs and calipers.
  - Glass, head, tail and indicator lights, bumpers, grille, mirrors, plates and trim.
- Buildings: five enterable shops and four house types.
  - Shops have storefront display windows, a canvas awning and interior finishes.
  - Houses have clapboard or brick walls, lit framed windows, shutters, porches, chimneys and gutters.
- Nature and props:
  - Trees: autumn oak with leaf canopy, bare tree and pine.
  - Street furniture: hedge, cast-iron street lamp, hydrant, mailbox, bin, bench, picket fence, stop sign, headstones and utility pole.
- Ground: asphalt, sidewalk, curb and lawn, each with colour and normal maps (WebP).

### World
- Cars face the direction they travel; the old bodies drove sideways. They are now real-world size.
- Wheels spin, the front wheels steer, and the body pitches and rolls.
- Streets: curbs, zebra crossings, stop bars and edge lines. The guardrails are removed.
- The north-south avenue now ends at the Hex Market instead of running through it.
- The south-east connector is re-routed, so it links both avenues and clears the Hearse Garage.
- Lamps and utility poles moved off the roadway onto the sidewalks.
- Seven new houses, each with a front path, mailbox, fence, hedges, bin and tree. Benches, hydrants, stop signs and shop driveways were added too.

### Rendering
- An OutputPass ends the post-processing chain, so every preset gets ACES tone mapping. Whites no longer clip and bloom.
- Only large silhouettes cast shadows.
- Medium preset changed: 3 extra lights and a 0.85 render scale.

### Driving and balance (PRs 18 to 20)
- Car collision samples the nose, centre and tail. A car touching a post can always reverse out; before, cars became permanently trapped.
- No-Face cannot hit Chase through a moving car, and ramming him at speed stuns him.
- No-Face contact damage was rebalanced: 1.6 s between hits, plus knockback.
- Traffic follows the right-hand lanes through the central intersection and brakes for Chase and other vehicles.
- New procedural sounds: candy pickup, candy bomb throw and burst, stun, menu clicks, victory, brakes, car doors and leaf rustle. Ambience ducks while menus are open.

### Evidence (HP AIO, local)
- Performance at 1920x1080: Low 43.6 fps (p95 33.5 ms); Medium 26.1 fps.
- Real five-mission walkthrough with sound on Low: completed in 58.8 s at 43.7 fps.
  - Recording: `C:\Users\enter\HalloweenHeat_Evidence\campaign_new_city_2026-12-27_low.mp4`.


## 2026-12-27: Production shell (main fb4c525, PRs 3 to 14)
### Privacy
- Removed all five private reference photos from the current tree and from the deployed site. They are kept locally off-repo.
- Added a deploy guard and a CI privacy check.
- History was not rewritten, per Angela.

### Character
- Integrated the GLB Factory Chase: 41 bones, 14 clips, sized from the skeleton.
- Idle, walk and run play at speeds matched to movement. Blinking is automatic.
- New actions: jump (Space), sit and rest (X), wave (T), reach on interact, point on throw.

### Interface
- Title screen with New Game, Continue, Settings, Controls, Credits and Quit.
- Pause menu: Resume, Save, Settings, Controls, Restart and Quit to Title. The game also pauses automatically when the tab is hidden.
- Settings:
  - Master, music and effects volume.
  - Quality preset and resolution scale.
  - Camera sensitivity and invert Y.
  - Reduced flashes and shake.
  - Touch controls toggle.
- Gamepad support (standard mapping) for play and menus. Touch joystick, buttons and drag-to-look.
- Developer readouts are hidden. The glow is toned down and the minimap no longer overlaps the panels.

### Saves
- Versioned and checksummed, with verified writes and a rotating backup that repairs a damaged save automatically.
- Autosaves on progress and every 30 s.
- Restores the mission, inventory, collectibles, position, camera, vehicles, No-Face and upgrades.

### Gameplay fixes
- Progress reads 5/5 on completion.
- Old messages clear on restart.
- Timers use real time, so slow devices no longer run in slow motion.
- Camera collision against buildings and lamp posts.
- F is now used only to enter vehicles.

### Performance (HP AIO, Ryzen 3 7320U iGPU, 1080p)
- Low preset: 50 fps (p95 33 ms), up from 18. Medium: 30 fps, up from 12. The original build ran at 6 fps.
- Changes:
  - Removed per-lamp cube shadows.
  - Added a light budget for each preset.
  - Lamp light pools replace point lights on Low and Medium.
  - Fixed a particle memory leak.
  - Added a resolution scale setting.

### Engineering
- CI (`test`): syntax check, privacy guard and a 41-check Playwright smoke test.
- Branch protection on `main`.
- Deploy-time cache busting.

### Rollback
- Revert the merge commit on a branch and open a PR (CI must pass). Never force-push.
- The previous character model is kept in `assets/models/legacy/chase_prototype_v1.glb`.
- Pages redeploys automatically from `main`.
