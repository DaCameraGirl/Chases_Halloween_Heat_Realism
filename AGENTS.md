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

## Hosting
- Current: GitHub Pages (keep it until the replacement passes acceptance).
- Planned: `chaseshalloweenheat.compassultra.com` on existing CheetahCloud infrastructure, coordinated with the CheetahCloud-CICD maintainer (HP-08). No Vercel or Netlify.

<!-- quality-standards v1 (Angela, 2026-12-27). Keep this block the same in every project; put project details outside it. -->
## Quality and release standards (permanent, every project)

AI-generated code meets the same standards as professionally developed human-written code.

- Every change has a regression test. Never weaken, skip or delete an existing assertion just to make CI pass.
- Every control must do its job, not just react to a click. Test complete customer workflows through the real interface.
- Games: real gameplay and visual acceptance. Desktop: the installed package. Mobile: emulator and physical device are separate results.
- Verify security, account isolation, permissions, billing, persistence and recovery where they apply.
- A deployment names the exact verified commit, has a rollback procedure, and is checked after it is live.
- Call a check passed, failed, skipped, not run, unavailable or not applicable, and say where it ran. Never report a skipped, unavailable or unexecuted test as passed.
- High-risk changes (sign-in, permissions, billing, stored data, secrets, deployment, CI) get a review from another session or Angela wherever practical. Write down who reviewed.
- Severity decides: open critical defects block a release; unrelated cosmetic ones do not delay verified improvements.
- Production issue: reproduce it, find the root cause, fix it, add a test that fails without the fix.
- Ownership, deployment procedures and resource limits stay as they are. No second testing project, no restart of finished work.
<!-- /quality-standards -->

Full text, severity table, evidence templates and the check: `docs/QUALITY-STANDARDS.md` in the private repository DaCameraGirl/CheetahCloud-CICD.
