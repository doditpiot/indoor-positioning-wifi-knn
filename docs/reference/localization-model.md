# Localization model

The positioning engine uses **weighted K-nearest neighbors** over a Wi-Fi RSSI fingerprint database generated from two floors.

## Building model

- Building footprint: `20 m x 12 m`
- Floor count: `2`
- Access points: `8`
- Reference fingerprints: `40`
- KNN neighborhood size: `K = 4`

## Fingerprint generation

Each reference point stores an RSSI value for every access point. The synthetic fingerprints are computed from:

- transmitter power
- path-loss attenuation
- floor attenuation penalty
- deterministic point-specific variation

## Weighted KNN estimation

For a new terminal sample, the observed RSSI vector is compared with every stored fingerprint. The engine then:

1. ranks all reference fingerprints by Euclidean RSSI distance,
2. selects the `K = 4` closest fingerprints,
3. converts the KNN distances into raw inverse-distance weights,
4. performs a floor vote using the raw KNN weights,
5. normalizes the selected weights on the winning floor,
6. estimates the final position from the weighted average of the active KNN neighbors.

## Distance in RSSI space

```text
D(p) = sqrt(sum((RSSI_observed_i - RSSI_reference_i)^2))
```

A smaller value means the observed terminal RSSI vector is closer to the stored fingerprint of a reference point.

## KNN weight

```text
w_i = 1 / (D_i + epsilon)
```

The closest KNN neighbors have the largest weights and therefore contribute more to the final position.
