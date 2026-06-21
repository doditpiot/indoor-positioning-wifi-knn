const viewerElement = document.getElementById('viewer');
const positionInfoElement = document.getElementById('positionInfo');
const rssiTableElement = document.getElementById('rssiTable');
const calculationStepsElement = document.getElementById('calculationSteps');
const nearestPointsElement = document.getElementById('nearestPoints');
const refreshButton = document.getElementById('refreshButton');
const serverStatusElement = document.getElementById('serverStatus');
const serverBadgeElement = document.getElementById('serverBadge');
const referencePointCountElement = document.getElementById('referencePointCount');

const state = {
  layout: null,
  simulation: null,
  sceneReady: false,
  objects: {
    labels: [],
    trueMarker: null,
    estimatedMarker: null,
    errorLine: null,
    selectedReferenceMarkers: [],
  },
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x000000, 42, 90);

const camera = new THREE.PerspectiveCamera(48, viewerElement.clientWidth / viewerElement.clientHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(viewerElement.clientWidth, viewerElement.clientHeight);
renderer.shadowMap.enabled = true;
viewerElement.appendChild(renderer.domElement);

const target = new THREE.Vector3(10, 4.2, 6);
const orbit = {
  radius: 31,
  theta: -0.72,
  phi: 1.05,
  dragging: false,
  lastX: 0,
  lastY: 0,
};

function updateCamera() {
  const sinPhi = Math.sin(orbit.phi);
  camera.position.set(
    target.x + orbit.radius * sinPhi * Math.sin(orbit.theta),
    target.y + orbit.radius * Math.cos(orbit.phi),
    target.z + orbit.radius * sinPhi * Math.cos(orbit.theta),
  );
  camera.lookAt(target);
}

function installOrbitControls() {
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    orbit.dragging = true;
    orbit.lastX = event.clientX;
    orbit.lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!orbit.dragging) return;
    const dx = event.clientX - orbit.lastX;
    const dy = event.clientY - orbit.lastY;
    orbit.lastX = event.clientX;
    orbit.lastY = event.clientY;
    orbit.theta -= dx * 0.006;
    orbit.phi = Math.max(0.35, Math.min(1.45, orbit.phi + dy * 0.004));
    updateCamera();
  });

  canvas.addEventListener('pointerup', (event) => {
    orbit.dragging = false;
    canvas.releasePointerCapture(event.pointerId);
  });

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    orbit.radius = Math.max(18, Math.min(48, orbit.radius + event.deltaY * 0.02));
    updateCamera();
  }, { passive: false });
}

function createTextSprite(text, options = {}) {
  const fontSize = options.fontSize ?? 42;
  const paddingX = 24;
  const paddingY = 16;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  context.font = `700 ${fontSize}px Arial`;
  const width = Math.ceil(context.measureText(text).width + paddingX * 2);
  const height = fontSize + paddingY * 2;
  canvas.width = width;
  canvas.height = height;
  context.font = `700 ${fontSize}px Arial`;
  context.fillStyle = options.background ?? 'rgba(0,0,0,0.72)';
  context.strokeStyle = options.border ?? 'rgba(255,255,255,0.18)';
  context.lineWidth = 3;
  roundRect(context, 2, 2, width - 4, height - 4, 18);
  context.fill();
  context.stroke();
  context.fillStyle = options.color ?? '#ffffff';
  context.textBaseline = 'middle';
  context.fillText(text, paddingX, height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width / 95, height / 95, 1);
  state.objects.labels.push(sprite);
  return sprite;
}

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function addLabel(text, position, options = {}) {
  const sprite = createTextSprite(text, options);
  sprite.position.copy(position);
  scene.add(sprite);
  return sprite;
}

function createMaterial(color, options = {}) {
  return new THREE.MeshPhongMaterial({
    color,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    shininess: options.shininess ?? 50,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });
}

function createFloor(building, floor) {
  const group = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(building.width, 0.22, building.depth),
    createMaterial(0x101622, { transparent: true, opacity: 0.82, shininess: 80 }),
  );
  plate.position.set(building.width / 2, floor.elevation, building.depth / 2);
  plate.receiveShadow = true;
  group.add(plate);

  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(building.width, 0.24, building.depth)),
    new THREE.LineBasicMaterial({ color: 0x9aaaff, transparent: true, opacity: 0.32 }),
  );
  edge.position.copy(plate.position);
  group.add(edge);

  const cellLineMaterial = new THREE.LineBasicMaterial({ color: 0x465172, transparent: true, opacity: 0.36 });
  for (let x = 0; x <= building.width; x += 4) {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, floor.elevation + 0.14, 0),
      new THREE.Vector3(x, floor.elevation + 0.14, building.depth),
    ]);
    group.add(new THREE.Line(geometry, cellLineMaterial));
  }
  for (let z = 0; z <= building.depth; z += 3) {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, floor.elevation + 0.15, z),
      new THREE.Vector3(building.width, floor.elevation + 0.15, z),
    ]);
    group.add(new THREE.Line(geometry, cellLineMaterial));
  }

  addLabel(floor.label, new THREE.Vector3(1.4, floor.elevation + 0.65, building.depth + 0.8), {
    fontSize: 38,
    background: 'rgba(12,18,32,0.8)',
  });

  scene.add(group);
}

function buildScene(layout) {
  const { building, accessPoints, referencePoints } = layout;
  referencePointCountElement.textContent = String(referencePoints.length);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.62);
  scene.add(ambientLight);

  const mainLight = new THREE.DirectionalLight(0xffffff, 1.05);
  mainLight.position.set(12, 30, 18);
  mainLight.castShadow = true;
  scene.add(mainLight);

  const blueLight = new THREE.PointLight(0x5068ff, 2.2, 70, 1.8);
  blueLight.position.set(10, 10, 6);
  scene.add(blueLight);

  for (const floor of building.floors) {
    createFloor(building, floor);
  }

  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 6.1, 2.2),
    createMaterial(0x202a3d, { transparent: true, opacity: 0.72 }),
  );
  shaft.position.set(building.width - 1.2, 3, 1.2);
  scene.add(shaft);
  addLabel('Vertical shaft', new THREE.Vector3(building.width - 1.2, 6.6, 1.2), { fontSize: 30 });

  for (const ap of accessPoints) {
    addAccessPoint(ap);
  }

  for (const point of referencePoints) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 12),
      createMaterial(0x778196, { transparent: true, opacity: 0.7 }),
    );
    marker.position.set(point.x, point.z + 0.03, point.y);
    scene.add(marker);
  }

  updateCamera();
  installOrbitControls();
  state.sceneReady = true;
}

function addAccessPoint(ap) {
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.20, 0.58),
    createMaterial(0x5b72ff, { emissive: 0x1f2d91, emissiveIntensity: 0.45 }),
  );
  base.position.set(ap.x, ap.z, ap.y);
  base.castShadow = true;
  scene.add(base);

  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.75, 10),
    createMaterial(0xd5dcff),
  );
  antenna.position.set(ap.x, ap.z + 0.42, ap.y);
  scene.add(antenna);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.015, 8, 54),
    new THREE.MeshBasicMaterial({ color: 0x5b72ff, transparent: true, opacity: 0.34 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(ap.x, ap.z - 0.05, ap.y);
  scene.add(ring);

  addLabel(ap.id, new THREE.Vector3(ap.x, ap.z + 0.92, ap.y), {
    fontSize: 34,
    background: 'rgba(18,25,46,0.82)',
    color: '#dfe5ff',
  });
}

function ensureLiveMarkers() {
  if (!state.objects.trueMarker) {
    state.objects.trueMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 24, 24),
      createMaterial(0xff4b55, { emissive: 0x801015, emissiveIntensity: 0.55 }),
    );
    scene.add(state.objects.trueMarker);
  }
  if (!state.objects.estimatedMarker) {
    state.objects.estimatedMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 24, 24),
      createMaterial(0x00d084, { emissive: 0x005b38, emissiveIntensity: 0.55 }),
    );
    scene.add(state.objects.estimatedMarker);
  }
}

function clearSelectedReferenceMarkers() {
  for (const marker of state.objects.selectedReferenceMarkers) {
    scene.remove(marker);
    marker.geometry.dispose();
    marker.material.dispose();
  }
  state.objects.selectedReferenceMarkers = [];
}

function updateSceneFromSimulation(simulation) {
  ensureLiveMarkers();
  clearSelectedReferenceMarkers();

  const truePosition = simulation.truePosition;
  const estimated = simulation.estimation.estimatedPosition;
  state.objects.trueMarker.position.set(truePosition.x, truePosition.z + 0.26, truePosition.y);
  state.objects.estimatedMarker.position.set(estimated.x, estimated.z + 0.30, estimated.y);

  if (state.objects.errorLine) {
    scene.remove(state.objects.errorLine);
    state.objects.errorLine.geometry.dispose();
    state.objects.errorLine.material.dispose();
  }

  const lineGeometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(truePosition.x, truePosition.z + 0.28, truePosition.y),
    new THREE.Vector3(estimated.x, estimated.z + 0.32, estimated.y),
  ]);
  state.objects.errorLine = new THREE.Line(
    lineGeometry,
    new THREE.LineDashedMaterial({ color: 0xffc857, dashSize: 0.28, gapSize: 0.16 }),
  );
  state.objects.errorLine.computeLineDistances();
  scene.add(state.objects.errorLine);

  for (const neighbor of simulation.estimation.nearest) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 18, 18),
      createMaterial(neighbor.floor === estimated.floor ? 0xffc857 : 0x8ea0ff, {
        emissive: neighbor.floor === estimated.floor ? 0x5a3500 : 0x1a2c86,
        emissiveIntensity: 0.45,
      }),
    );
    const floorElevation = neighbor.floor === 'F2' ? 6 : 0;
    marker.position.set(neighbor.x, floorElevation + 1.27, neighbor.y);
    scene.add(marker);
    state.objects.selectedReferenceMarkers.push(marker);
  }
}

function renderPositionInfo(simulation) {
  const truePosition = simulation.truePosition;
  const estimated = simulation.estimation.estimatedPosition;
  const error = simulation.trace.errorDistance;
  const floorCorrect = simulation.trace.floorCorrect;

  positionInfoElement.innerHTML = `
    <strong>True position:</strong><br>
    ${truePosition.floorLabel} · (${truePosition.x.toFixed(2)}m, ${truePosition.y.toFixed(2)}m)<br><br>
    <strong>Estimated position:</strong><br>
    ${estimated.floorLabel} · (${estimated.x.toFixed(2)}m, ${estimated.y.toFixed(2)}m)<br><br>
    <strong>Floor decision:</strong><br>
    <span class="${floorCorrect ? 'ok' : 'warn'}">${floorCorrect ? 'correct floor' : 'cross-floor estimate'}</span><br><br>
    <strong>Localization error:</strong><br>
    ${error === null ? 'not available across floors' : `${error.toFixed(3)}m`}
  `;
}

function renderRssiTable(simulation) {
  rssiTableElement.innerHTML = simulation.accessPoints.map((ap) => `
    <div class="list-row">
      <strong>${ap.id}</strong>
      <small>${ap.floor} · corner (${ap.x}, ${ap.y})</small>
      <span>${simulation.observedFingerprint[ap.id]} dBm</span>
    </div>
  `).join('');
}

function renderNearestPoints(simulation) {
  nearestPointsElement.innerHTML = simulation.estimation.nearest.map((point) => `
    <div class="list-row">
      <strong>K#${point.rank} ${point.id}</strong>
      <small>${point.floorLabel} · (${point.x}, ${point.y}) · fingerprint d=${point.distance.toFixed(2)}</small>
      <span title="Raw inverse-distance KNN weight">raw w=${point.weight.toFixed(4)}</span>
    </div>
  `).join('');
}

function renderCalculationSteps(simulation) {
  const observation = Object.entries(simulation.observedFingerprint)
    .map(([id, value]) => `<li><code>${id}</code> = ${value} dBm</li>`)
    .join('');

  const nearest = simulation.trace.nearest
    .map((point) => {
      const active = point.active ? '<span class="badge">used</span>' : '<span class="badge">floor mismatch</span>';
      return `<li>${point.id} · ${point.floorLabel} · fingerprint distance ${point.distance.toFixed(3)} · normalized KNN contribution ${point.normalizedWeight.toFixed(4)} ${active}</li>`;
    })
    .join('');

  const floorScores = Object.entries(simulation.trace.weightedFloorDecision)
    .map(([floor, score]) => `<li>${floor}: ${score.toFixed(5)}</li>`)
    .join('');

  calculationStepsElement.innerHTML = `
    <div class="step">
      <h3>1. RSSI vector</h3>
      <p>The server receives one RSSI value from every access point.</p>
      <ul>${observation}</ul>
    </div>
    <div class="step">
      <h3>2. Fingerprint distance in RSSI space</h3>
      <p>Each stored reference fingerprint is compared with the observed vector before KNN ranking.</p>
      <p><code>d = sqrt(sum((observed - reference)^2))</code></p>
    </div>
    <div class="step">
      <h3>3. KNN neighbor selection (K = 4)</h3>
      <p>The algorithm keeps the 4 closest reference fingerprints in RSSI space, then applies inverse-distance weighting to estimate the terminal position.</p>
      <ul>${nearest}</ul>
    </div>
    <div class="step">
      <h3>4. KNN floor vote</h3>
      <p>The raw inverse-distance weights of the K neighbors are summed by floor. The floor with the strongest KNN vote is selected.</p>
      <ul>${floorScores}</ul>
    </div>
    <div class="step">
      <h3>5. Weighted KNN coordinates</h3>
      <p>The final coordinates are computed from the normalized contributions of the active K neighbors.</p>
      <p>Estimated output: <strong>${simulation.estimation.estimatedPosition.floorLabel}</strong> · <strong>(${simulation.estimation.estimatedPosition.x.toFixed(2)}, ${simulation.estimation.estimatedPosition.y.toFixed(2)})m</strong></p>
    </div>
  `;
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} on ${url}`);
  }
  return response.json();
}

async function checkServerStatus() {
  try {
    await fetchJson('/api/health');
    serverStatusElement.textContent = 'server online';
    serverBadgeElement.classList.remove('offline');
    serverBadgeElement.classList.add('online');
  } catch (_error) {
    serverStatusElement.textContent = 'server offline';
    serverBadgeElement.classList.remove('online');
    serverBadgeElement.classList.add('offline');
  }
}

async function loadLayout() {
  state.layout = await fetchJson('/api/layout');
  buildScene(state.layout);
}

async function loadSimulation() {
  refreshButton.disabled = true;
  refreshButton.textContent = 'Calculating...';
  try {
    state.simulation = await fetchJson('/api/simulations/random');
    updateSceneFromSimulation(state.simulation);
    renderPositionInfo(state.simulation);
    renderRssiTable(state.simulation);
    renderNearestPoints(state.simulation);
    renderCalculationSteps(state.simulation);
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = 'New terminal position';
  }
}

function handleResize() {
  const width = viewerElement.clientWidth;
  const height = viewerElement.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

function animate() {
  requestAnimationFrame(animate);
  renderer.render(scene, camera);
}

async function bootstrap() {
  if (!window.THREE) {
    throw new Error('Three.js is not available. Run npm install and restart the server.');
  }
  await checkServerStatus();
  await loadLayout();
  await loadSimulation();
  animate();
}

window.addEventListener('resize', handleResize);
refreshButton.addEventListener('click', () => loadSimulation().catch(console.error));

bootstrap().catch((error) => {
  console.error(error);
  positionInfoElement.innerHTML = `<span class="warn">${error.message}</span>`;
});
