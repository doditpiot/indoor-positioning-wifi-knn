const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ACCESS_POINTS,
  REFERENCE_POINTS,
  createRandomPosition,
  simulateObservation,
  estimatePosition,
  generateSimulation,
} = require('../src/engine/fingerprintEngine');

test('access points are deployed at extreme floor corners', () => {
  assert.equal(ACCESS_POINTS.length, 8);
  const floor1 = ACCESS_POINTS.filter((ap) => ap.floor === 'F1');
  const floor2 = ACCESS_POINTS.filter((ap) => ap.floor === 'F2');
  assert.equal(floor1.length, 4);
  assert.equal(floor2.length, 4);
});

test('reference fingerprint database contains two floors', () => {
  assert.equal(REFERENCE_POINTS.length, 40);
  const uniqueFloors = new Set(REFERENCE_POINTS.map((point) => point.floor));
  assert.deepEqual([...uniqueFloors].sort(), ['F1', 'F2']);
});

test('weighted kNN keeps the estimate inside building bounds', () => {
  const truePosition = createRandomPosition(() => 0.25);
  const observation = simulateObservation(truePosition, () => 0.5);
  const estimation = estimatePosition(observation);

  assert.ok(estimation.estimatedPosition.x >= 0);
  assert.ok(estimation.estimatedPosition.x <= 20);
  assert.ok(estimation.estimatedPosition.y >= 0);
  assert.ok(estimation.estimatedPosition.y <= 12);
  assert.ok(['F1', 'F2'].includes(estimation.estimatedPosition.floor));
});

test('simulation payload exposes a complete trace', () => {
  const simulation = generateSimulation(() => 0.42);
  assert.equal(simulation.accessPoints.length, 8);
  assert.equal(simulation.referencePoints.length, 40);
  assert.equal(simulation.estimation.nearest.length, 4);
  assert.equal(simulation.algorithm.name, 'Weighted KNN fingerprinting');
  assert.equal(simulation.algorithm.k, 4);
  assert.ok(typeof simulation.trace.errorDistance === 'number' || simulation.trace.errorDistance === null);
});
