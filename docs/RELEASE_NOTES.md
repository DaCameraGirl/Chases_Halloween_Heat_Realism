# Release notes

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
