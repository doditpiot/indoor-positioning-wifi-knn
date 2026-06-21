# API reference

## GET `/api/health`

Returns a simple backend status payload.

## GET `/api/layout`

Returns the static building layout:

- floor definitions,
- access point coordinates,
- weighted KNN configuration,
- reference fingerprint coordinates.

## GET `/api/simulations/random`

Returns a full weighted KNN simulation packet containing:

- the true terminal position,
- the observed RSSI fingerprint,
- the selected KNN neighbors,
- the weighted KNN estimation,
- the floor vote,
- the calculation trace.

## POST `/api/position/estimate`

Runs the weighted KNN estimator on a client-supplied `observedFingerprint` object.

The request body must contain one RSSI value per access point.
