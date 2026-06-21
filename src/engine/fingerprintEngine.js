const BUILDING = {
  width: 20,
  depth: 12,
  floors: [
    { id: 'F1', level: 1, elevation: 0, label: 'Floor 1' },
    { id: 'F2', level: 2, elevation: 6, label: 'Floor 2' },
  ],
};

const ACCESS_POINTS = [
  { id: 'AP-1', floor: 'F1', x: 0, y: 0, z: 2.6, label: 'AP-1' },
  { id: 'AP-2', floor: 'F1', x: BUILDING.width, y: 0, z: 2.6, label: 'AP-2' },
  { id: 'AP-3', floor: 'F1', x: BUILDING.width, y: BUILDING.depth, z: 2.6, label: 'AP-3' },
  { id: 'AP-4', floor: 'F1', x: 0, y: BUILDING.depth, z: 2.6, label: 'AP-4' },
  { id: 'AP-5', floor: 'F2', x: 0, y: 0, z: 8.6, label: 'AP-5' },
  { id: 'AP-6', floor: 'F2', x: BUILDING.width, y: 0, z: 8.6, label: 'AP-6' },
  { id: 'AP-7', floor: 'F2', x: BUILDING.width, y: BUILDING.depth, z: 8.6, label: 'AP-7' },
  { id: 'AP-8', floor: 'F2', x: 0, y: BUILDING.depth, z: 8.6, label: 'AP-8' },
];

const GRID_X = [2, 6, 10, 14, 18];
const GRID_Y = [2, 5, 8, 10.5];
// KNN neighborhood size used by the localization engine.
const K_NEIGHBORS = 4;
const FLOOR_PENALTY_DB = 16;
const TX_POWER_DBM = -32;
const PATH_LOSS_EXPONENT = 2.15;

function euclideanDistance3D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function computeRssiForPoint(point, ap, noise = 0) {
  const apPosition = { x: ap.x, y: ap.y, z: ap.z };
  const pointPosition = { x: point.x, y: point.y, z: point.z };
  const distance = Math.max(1, euclideanDistance3D(apPosition, pointPosition));
  const sameFloor = point.floor === ap.floor;
  const floorPenalty = sameFloor ? 0 : FLOOR_PENALTY_DB;
  const rssi = TX_POWER_DBM - 10 * PATH_LOSS_EXPONENT * Math.log10(distance) - floorPenalty + noise;
  return Number(rssi.toFixed(2));
}

function pseudoNoise(seed, offset = 0) {
  const value = Math.sin(seed * 12.9898 + offset * 78.233) * 43758.5453;
  return (value - Math.floor(value) - 0.5) * 2;
}

function buildFingerprintDatabase() {
  const referencePoints = [];
  let index = 1;

  for (const floor of BUILDING.floors) {
    for (const x of GRID_X) {
      for (const y of GRID_Y) {
        const point = {
          id: `RP-${index.toString().padStart(2, '0')}`,
          floor: floor.id,
          floorLabel: floor.label,
          x,
          y,
          z: floor.elevation + 1.2,
        };

        const fingerprint = {};
        for (const ap of ACCESS_POINTS) {
          const deterministicNoise = pseudoNoise(index, ap.id.length) * 1.8;
          fingerprint[ap.id] = computeRssiForPoint(point, ap, deterministicNoise);
        }

        referencePoints.push({
          ...point,
          fingerprint,
        });
        index += 1;
      }
    }
  }

  return referencePoints;
}

const REFERENCE_POINTS = buildFingerprintDatabase();

function createRandomPosition(random = Math.random) {
  const floor = BUILDING.floors[Math.floor(random() * BUILDING.floors.length)];
  const x = Number((1 + random() * (BUILDING.width - 2)).toFixed(2));
  const y = Number((1 + random() * (BUILDING.depth - 2)).toFixed(2));
  return {
    floor: floor.id,
    floorLabel: floor.label,
    x,
    y,
    z: floor.elevation + 1.2,
  };
}

function simulateObservation(position, random = Math.random) {
  const rssi = {};
  for (const ap of ACCESS_POINTS) {
    const noise = (random() - 0.5) * 4;
    rssi[ap.id] = computeRssiForPoint(position, ap, noise);
  }
  return rssi;
}

function fingerprintDistance(referenceFingerprint, observedFingerprint) {
  let sum = 0;
  for (const ap of ACCESS_POINTS) {
    const delta = referenceFingerprint[ap.id] - observedFingerprint[ap.id];
    sum += delta * delta;
  }
  return Math.sqrt(sum);
}

function estimatePosition(observedFingerprint, options = {}) {
  // Weighted K-nearest neighbors over the RSSI fingerprint database.
  // The K closest fingerprints are selected in RSSI space, then weighted by inverse distance.
  const k = options.k ?? K_NEIGHBORS;
  const ranked = REFERENCE_POINTS.map((referencePoint) => {
    const distance = fingerprintDistance(referencePoint.fingerprint, observedFingerprint);
    const weight = 1 / (distance + 1e-6);
    return {
      referencePoint,
      distance,
      weight,
    };
  }).sort((a, b) => a.distance - b.distance);

  // Keep the K closest reference fingerprints.
  const nearest = ranked.slice(0, k);
  const floorScores = new Map();
  for (const neighbor of nearest) {
    const score = floorScores.get(neighbor.referencePoint.floor) ?? 0;
    floorScores.set(neighbor.referencePoint.floor, score + neighbor.weight);
  }

  let estimatedFloor = nearest[0].referencePoint.floor;
  let bestFloorScore = -Infinity;
  for (const [floor, score] of floorScores.entries()) {
    if (score > bestFloorScore) {
      bestFloorScore = score;
      estimatedFloor = floor;
    }
  }

  const floorLabel = BUILDING.floors.find((floor) => floor.id === estimatedFloor)?.label ?? estimatedFloor;
  const sameFloorNeighbors = nearest.filter((neighbor) => neighbor.referencePoint.floor === estimatedFloor);
  const weightedNeighbors = sameFloorNeighbors.length > 0 ? sameFloorNeighbors : nearest;
  const totalWeight = weightedNeighbors.reduce((sum, item) => sum + item.weight, 0);

  let x = 0;
  let y = 0;
  for (const neighbor of weightedNeighbors) {
    x += (neighbor.referencePoint.x * neighbor.weight) / totalWeight;
    y += (neighbor.referencePoint.y * neighbor.weight) / totalWeight;
  }

  return {
    estimatedPosition: {
      floor: estimatedFloor,
      floorLabel,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: (BUILDING.floors.find((floor) => floor.id === estimatedFloor)?.elevation ?? 0) + 1.2,
    },
    nearest: nearest.map((neighbor, index) => ({
      rank: index + 1,
      id: neighbor.referencePoint.id,
      floor: neighbor.referencePoint.floor,
      floorLabel: neighbor.referencePoint.floorLabel,
      x: neighbor.referencePoint.x,
      y: neighbor.referencePoint.y,
      distance: Number(neighbor.distance.toFixed(4)),
      weight: Number(neighbor.weight.toFixed(6)),
      fingerprint: neighbor.referencePoint.fingerprint,
    })),
    rankedCount: ranked.length,
    k,
    floorScores: Object.fromEntries([...floorScores.entries()].map(([floor, score]) => [floor, Number(score.toFixed(6))])),
  };
}

function buildCalculationTrace(observedFingerprint, estimation, truePosition = null) {
  const nearest = estimation.nearest;
  const totalWeight = nearest
    .filter((neighbor) => neighbor.floor === estimation.estimatedPosition.floor)
    .reduce((sum, neighbor) => sum + neighbor.weight, 0);

  const normalized = nearest.map((neighbor) => {
    const active = neighbor.floor === estimation.estimatedPosition.floor;
    const normalizedWeight = active && totalWeight > 0 ? neighbor.weight / totalWeight : 0;
    return {
      ...neighbor,
      normalizedWeight: Number(normalizedWeight.toFixed(6)),
      active,
    };
  });

  const errorDistance = truePosition && truePosition.floor === estimation.estimatedPosition.floor
    ? Number(Math.sqrt(
      Math.pow(truePosition.x - estimation.estimatedPosition.x, 2) +
      Math.pow(truePosition.y - estimation.estimatedPosition.y, 2),
    ).toFixed(3))
    : null;

  return {
    observedFingerprint,
    nearest: normalized,
    weightedFloorDecision: estimation.floorScores,
    finalEstimate: estimation.estimatedPosition,
    truePosition,
    errorDistance,
    floorCorrect: truePosition ? truePosition.floor === estimation.estimatedPosition.floor : null,
  };
}

function generateSimulation(random = Math.random) {
  const truePosition = createRandomPosition(random);
  const observedFingerprint = simulateObservation(truePosition, random);
  const estimation = estimatePosition(observedFingerprint);
  const trace = buildCalculationTrace(observedFingerprint, estimation, truePosition);

  return {
    building: BUILDING,
    accessPoints: ACCESS_POINTS,
    referencePoints: REFERENCE_POINTS,
    algorithm: { name: 'Weighted KNN fingerprinting', k: K_NEIGHBORS },
    truePosition,
    observedFingerprint,
    estimation,
    trace,
  };
}

function getLayout() {
  return {
    building: BUILDING,
    accessPoints: ACCESS_POINTS,
    algorithm: { name: 'Weighted KNN fingerprinting', k: K_NEIGHBORS },
    referencePoints: REFERENCE_POINTS.map((point) => ({
      id: point.id,
      floor: point.floor,
      floorLabel: point.floorLabel,
      x: point.x,
      y: point.y,
      z: point.z,
    })),
  };
}

module.exports = {
  BUILDING,
  ACCESS_POINTS,
  REFERENCE_POINTS,
  buildFingerprintDatabase,
  computeRssiForPoint,
  createRandomPosition,
  simulateObservation,
  estimatePosition,
  buildCalculationTrace,
  generateSimulation,
  getLayout,
};
