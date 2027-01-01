import test from 'node:test';
import assert from 'node:assert/strict';
import { movementSpeed, locomotionForSpeed, armGaitTarget, UNITS_PER_METRE } from '../js/locomotion.js';

test('normal and upgraded movement use walking clips, sprint uses running', () => {
  for (const boosted of [false, true]) {
    assert.equal(locomotionForSpeed(movementSpeed(false, boosted)).clip, 'Walk');
    assert.equal(locomotionForSpeed(movementSpeed(true, boosted)).clip, 'Run');
  }
});
test('blocked and invalid movement idle', () => {
  for (const speed of [0, 0.01, NaN, Infinity, -2]) assert.equal(locomotionForSpeed(speed).clip, 'Idle');
});
test('cadence follows achieved speed and stays bounded', () => {
  assert.ok(Math.abs(locomotionForSpeed(1.4 * UNITS_PER_METRE).timeScale - 1) < 1e-9);
  assert.ok(Math.abs(locomotionForSpeed(3.5 * UNITS_PER_METRE).timeScale - 1) < 1e-9);
  assert.ok(locomotionForSpeed(100).timeScale <= 1.8);
});
test('arms counter the thighs with relaxed side angles', () => {
  for (const side of ['Left', 'Right']) for (const running of [false, true]) {
    const target = armGaitTarget(0.4, side, running);
    assert.ok(target.x < 0);
    assert.equal(Math.abs(target.z), 0.07);
    assert.ok(target.elbow < 0);
    assert.ok(Math.abs(armGaitTarget(100, side, running).x) <= 0.65);
  }
});
