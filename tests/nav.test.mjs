// Vehicle route planning regression tests (pure logic, no browser).
// Run: node tests/nav.test.mjs
import assert from "node:assert/strict";
import { nextAdaptiveScale } from "../js/graphics.js";
import { NavGrid, SolidIndex, moveCircle } from "../js/physics.js";

const box = (minX, maxX, minZ, maxZ, extra = {}) => ({ minX, maxX, minZ, maxZ, ...extra });
const clearance = (x, z, solids) => Math.min(...solids.map(s => Math.hypot(Math.max(s.minX - x, 0, x - s.maxX), Math.max(s.minZ - z, 0, z - s.maxZ))));
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("PASS " + name); };

// Real solids around the 2026-12-28 failure, where the driving planner found no
// route although the car had about 1.9 m of clearance on every side.
const STUCK = [-9.752, 14.772];
const street = [
  box(-12.30, -11.70, 14.70, 15.30), box(-10.85, -10.35, 16.75, 17.25), box(-9.41, -8.21, 16.95, 18.15),
  box(-15.71, -14.67, 14.28, 15.32), box(-9.35, -9.05, 9.05, 9.35), box(-9.85, -9.35, 21.75, 22.25)
];

test("a car with real clearance is never boxed in by the planner", () => {
  const nav = new NavGrid(street, { agentRadius: 1.25, vehicle: true });
  const path = nav.path(...STUCK, -18, 32.5, { goalRadius: 8 });
  assert.ok(path?.length, "route expected");
  const [ex, ez] = path.at(-1);
  assert.ok(Math.hypot(ex + 18, ez - 32.5) <= 8, "ends inside the arrival radius");
});

test("vehicle routes keep the car's collision radius clear of solids", () => {
  const nav = new NavGrid(street, { agentRadius: 1.25, vehicle: true });
  let [ax, az] = STUCK;
  for (const [bx, bz] of nav.path(...STUCK, -18, 32.5, { goalRadius: 8 })) {
    for (let t = 0; t <= 1; t += 0.05) assert.ok(clearance(ax + (bx - ax) * t, az + (bz - az) * t, street) >= 1.0);
    [ax, az] = [bx, bz];
  }
});

test("doorway barriers and other cars block vehicles but not pedestrians", () => {
  const own = { id: "own" }, other = { id: "other" };
  const solids = [
    box(-47, -2, 0, 1), box(2, 47, 0, 1), box(-2, 2, 0, 1, { carOnly: true }),
    box(-1, 1, -6, -4, { car: other }), box(9, 11, -9, -7, { car: own })
  ];
  assert.ok(new NavGrid(solids).path(0, -10, 0, 10), "Chase walks through the doorway");
  const nav = new NavGrid(solids, { agentRadius: 1.25, vehicle: true, ignoreCar: own });
  assert.equal(nav.path(0, -10, 0, 10), null, "a car cannot");
  assert.ok(!nav.free(...nav.cellOf(0, -5)), "another car is an obstacle");
  assert.ok(nav.free(...nav.cellOf(10, -8)), "the driven car does not block itself");
});

test("a goal radius parks outside an unreachable objective", () => {
  const solids = [box(-4, 4, 6, 14)];
  const nav = new NavGrid(solids, { agentRadius: 1.25, vehicle: true });
  const end = nav.path(0, -10, 0, 10, { goalRadius: 6 }).at(-1);
  assert.ok(clearance(...end, solids) >= 1.25 - 1e-6);
  assert.ok(Math.hypot(end[0], end[1] - 10) <= 6);
});

test("pedestrian movement still slides along walls", () => {
  const pos = { x: 0, z: 0 };
  moveCircle(pos, 3, 3, 0.42, new SolidIndex([box(-10, 10, 1, 2)]));
  assert.ok(pos.x > 2.5 && pos.z < 0.6);
});
test("adaptive resolution lowers, recovers, stays in range and does not oscillate", () => {
  assert.ok(nextAdaptiveScale(1, 60, 0.7) < 1);
  assert.equal(nextAdaptiveScale(0.7, 60, 0.7), 0.7);
  assert.equal(nextAdaptiveScale(1, 10, 0.7), 1);
  assert.ok(nextAdaptiveScale(0.8, 15, 0.7) > 0.8);
  // Fully pixel-bound GPU: one step down from the slow threshold must not trigger a step up.
  assert.equal(nextAdaptiveScale(0.9, 35.1 * 0.81, 0.6), 0.9);
});
console.log(`All ${n} navigation tests passed`);
