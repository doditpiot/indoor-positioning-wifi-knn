# Indoor Fingerprint KNN Positioning Platform

A dual-floor indoor localization platform using Wi-Fi RSSI fingerprinting and weighted K-nearest neighbors positioning. The project combines a server-side fingerprinting engine, an Express API, and a Three.js dashboard that visualizes access points, reference fingerprints, KNN neighbors, floor decisions and estimated terminal coordinates.

## Author

HAMAILI Ahmed-Imad

## Overview

The platform models a small indoor building with two floors and eight Wi-Fi access points deployed at the extreme corner junctions of each floor. A fingerprint database is generated from reference points distributed across the building. For each terminal observation, the backend compares the observed RSSI vector with the stored fingerprints and estimates the most likely terminal position using **weighted KNN with K = 4 neighbors**.

## Features

- Two stacked floors rendered in 3D
- Eight labeled access points: AP-1 to AP-8
- Access points placed at floor corners for stronger geometric separation
- Reference fingerprint database across both floors
- RSSI vector generated for every access point
- **Weighted K-nearest neighbors localization with K = 4**
- KNN neighbor ranking based on RSSI fingerprint distance
- Floor decision based on inverse-distance KNN voting
- Final coordinate estimate from normalized KNN contributions
- Express API for layout, health status, simulation samples and position estimation
- Detailed calculation panel showing RSSI values, KNN neighbors, floor vote and final output
- Screenshots and technical figures included for GitHub documentation

## Screenshots

### Dashboard overview

![Dashboard overview](docs/screenshots/dashboard-overview.png)

### KNN calculation and selected neighbors

![Calculation trace and nearest reference points](docs/screenshots/calculation-and-nearest-points.png)

### RSSI observation panel

![RSSI observation panel](docs/screenshots/rssi-observation-panel.png)

## Runtime architecture

![Runtime architecture](docs/figures/runtime-architecture.svg)

## Fingerprinting and weighted KNN workflow

![Fingerprinting workflow](docs/figures/fingerprinting-workflow.svg)

## Project structure

```text
indoor-fingerprint-positioning-platform/
├── .github/workflows/
├── docs/
│   ├── figures/
│   ├── reference/
│   └── screenshots/
├── public/
│   ├── assets/
│   ├── scripts/
│   └── index.html
├── src/
│   └── engine/
├── tests/
├── package.json
└── server.js
```

## Access point layout

The building contains two floors:

| Floor | Access points | Placement |
| --- | --- | --- |
| Floor 1 | AP-1, AP-2, AP-3, AP-4 | Four extreme corners |
| Floor 2 | AP-5, AP-6, AP-7, AP-8 | Four extreme corners |

This placement gives every terminal observation a clearer RSSI signature because the access points are spread across the full building geometry instead of being clustered near the center.

## Weighted KNN localization

The positioning engine uses **weighted K-nearest neighbors** over the Wi-Fi RSSI fingerprint database.

For each terminal observation, the backend compares the observed RSSI vector with every stored reference fingerprint. The closest fingerprints are selected with:

```text
K = 4
```

The selected K neighbors are then weighted by inverse distance. Reference points with a closer RSSI profile receive a stronger contribution in the final coordinate estimate.

### 1. Fingerprint distance

```text
D(p) = sqrt(sum((RSSI_observed_i - RSSI_reference_i)^2))
```

### 2. KNN neighbor selection

```text
neighbors = top K reference fingerprints with the smallest D(p)
K = 4
```

### 3. Raw inverse-distance weight

```text
w_i = 1 / (D_i + epsilon)
```

### 4. Normalized KNN contribution

```text
w_i_norm = w_i / sum(w)
```

### 5. Coordinate estimate

```text
x_hat = sum(x_i * w_i_norm)
y_hat = sum(y_i * w_i_norm)
```

### 6. Floor vote

The floor is selected by summing the raw inverse-distance KNN weights per floor. The floor with the largest total weight becomes the final floor prediction.

## Sample result consistency

The displayed result in the screenshots is consistent with the weighted KNN calculation:

- K is set to 4;
- the 4 selected KNN neighbors are all on Floor 2;
- Floor 2 receives the highest inverse-distance KNN vote;
- the weighted coordinate estimate gives `(13.98, 2.74)m`;
- the localization error from `(14.84, 1.04)m` to `(13.98, 2.74)m` is approximately `1.905m`.

More details are available in [`docs/reference/results-validation.md`](docs/reference/results-validation.md).

## HTTP API

### `GET /api/health`

Returns the backend service status.

### `GET /api/layout`

Returns the building, floor, access point, algorithm and reference point layout.

### `GET /api/simulations/random`

Generates a new terminal sample and returns the full weighted KNN positioning trace.

### `POST /api/position/estimate`

Runs the weighted KNN estimator from a client-provided RSSI vector.

Example payload:

```json
{
  "observedFingerprint": {
    "AP-1": -48.3,
    "AP-2": -61.8,
    "AP-3": -70.2,
    "AP-4": -55.6,
    "AP-5": -67.4,
    "AP-6": -74.9,
    "AP-7": -80.1,
    "AP-8": -72.8
  }
}
```

## Local setup

```bash
npm install
npm start
```

The dashboard runs on:

```text
http://127.0.0.1:8091
```

A custom port can be used with the `PORT` environment variable.

### Windows CMD

```bat
set PORT=8091
npm start
```

### PowerShell

```powershell
$env:PORT=8091
npm start
```

### Linux/macOS

```bash
PORT=8091 npm start
```

## Tests

```bash
npm test
```

## Notes

The fingerprint database uses a deterministic radio propagation model with path-loss attenuation, cross-floor attenuation and controlled RSSI variation. Runtime terminal observations include additional signal variation so that each generated position produces a realistic fingerprinting scenario while keeping the weighted KNN calculation trace readable.
