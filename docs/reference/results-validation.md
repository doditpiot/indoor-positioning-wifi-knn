# Results validation

The dashboard exposes the intermediate values used by the weighted KNN positioning engine so that the estimated position can be checked from the displayed data.

## Sample weighted KNN result

For the sample shown in the screenshots, the KNN neighborhood size is:

```text
K = 4
```

The four selected KNN neighbors are all on Floor 2:

| KNN neighbor | Reference point | Coordinates | Fingerprint distance | Raw inverse-distance weight |
| --- | --- | --- | ---: | ---: |
| K#1 | RP-33 | (14, 2) | 6.841 | 0.1462 |
| K#2 | RP-34 | (14, 5) | 7.926 | 0.1262 |
| K#3 | RP-29 | (10, 2) | 8.355 | 0.1197 |
| K#4 | RP-37 | (18, 2) | 8.539 | 0.1171 |

The raw inverse-weight sum is approximately:

```text
0.1462 + 0.1262 + 0.1197 + 0.1171 = 0.5092
```

This matches the Floor 2 KNN vote displayed in the dashboard.

## Coordinate consistency

The displayed estimated position is computed from a weighted average of the four active KNN neighbors:

```text
x = (14 * 0.1462 + 14 * 0.1262 + 10 * 0.1197 + 18 * 0.1171) / 0.5092
x ~= 13.98

y = (2 * 0.1462 + 5 * 0.1262 + 2 * 0.1197 + 2 * 0.1171) / 0.5092
y ~= 2.74
```

The final output shown by the dashboard is therefore consistent with the selected KNN neighbors and their inverse-distance weights.

## Localization error

The sample screenshot shows:

```text
True position      = (14.84, 1.04)
Estimated position = (13.98, 2.74)
```

The error distance is:

```text
sqrt((14.84 - 13.98)^2 + (1.04 - 2.74)^2) ~= 1.905 m
```

This matches the localization error displayed by the dashboard.
