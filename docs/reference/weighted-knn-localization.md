# Weighted KNN localization

The project is centered around Wi-Fi RSSI fingerprinting with weighted K-nearest neighbors.

## Why KNN fits fingerprint positioning

Indoor RSSI values are noisy and depend on walls, floors, distance, device placement and access point geometry. Instead of converting RSSI directly into a physical distance, fingerprinting compares a new observation against previously known reference fingerprints.

KNN is a natural fit for this workflow: the terminal is estimated from the reference fingerprints that look the most similar in RSSI space.

## K value

The localization engine uses:

```text
K = 4
```

A small K keeps the estimate local while still reducing the impact of one noisy fingerprint. The dashboard highlights the four selected KNN neighbors and shows their raw and normalized contributions.

## Calculation pipeline

1. Build one RSSI vector from AP-1 to AP-8.
2. Compute the Euclidean RSSI distance against every stored fingerprint.
3. Sort the reference fingerprints by distance.
4. Keep the first four entries: the KNN neighbors.
5. Compute raw inverse-distance weights.
6. Vote on the most likely floor.
7. Normalize the active weights.
8. Compute the final x and y coordinates.

## Raw weight vs normalized contribution

The project displays two values:

- **raw inverse-distance weight**: used for KNN floor voting;
- **normalized KNN contribution**: used for final coordinate averaging.

This separation keeps the calculation trace readable and makes the result easier to verify from the dashboard.
