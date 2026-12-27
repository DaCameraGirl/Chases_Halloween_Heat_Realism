# Chase character interface (game ↔ GLB Factory)

The gameplay controller does not depend on the visual mesh. GLB Factory can replace
`assets/models/chase.glb` without code changes as long as this contract holds.

## Controller (owned by this repo)
- Collision and movement live in `js/physics.js` (`moveCircle`) and `js/main.js`.
  - Chase is a vertical capsule approximated by a circle of radius **0.42 game units** that slides along walls.
  - None of this reads the mesh, its bounds or its bones.
- Animation is driven by the speed actually achieved (`chase.currentSpeed`), not by input.
  - Walk and Run play at a time scale of the achieved speed divided by the clip's real speed (Walk 1.4 m/s, Run 3.5 m/s). Blocked movement therefore plays Idle and never runs in place.
- The camera frames a point 1.62 units above the feet, so it does not depend on the mesh either.

## Mesh contract (owned by GLB Factory)
| Item | Requirement |
|---|---|
| File | `assets/models/chase.glb` (glTF 2.0 binary, Draco/Meshopt not required) |
| Scale | Real height 1.80 m, feet at y = 0, facing +Z |
| Skeleton | Humanoid with bones named `Head`, `LeftFoot`, `RightFoot` (used only for sizing) |
| Loop clips | `Idle`, `Walk`, `Run` (required), `Talk`, `LookAround` (optional) |
| One-shot clips | `Jump`, `Sit`, `Wave`, `Grip`, `Point`, `TurnLeft`, `TurnRight` (optional; missing clips are skipped) |
| Root motion | In place. The game moves the root; clips must not translate the hips forward |
| Budget | Under 60k triangles and 2048² textures, so Low graphics stays at 30+ fps on the HP AIO |
| Privacy | Never embed or ship the private reference photographs; only the finished GLB is published |

## Swapping in a new model
1. Drop the GLB at `assets/models/chase.glb` on a feature branch.
2. Run the smoke test plus `tests/walkthrough.mjs`, and check the Walk and Run foot sliding at 4.8 and 6.8 u/s.
3. Open a PR and merge after the `test` check passes.
