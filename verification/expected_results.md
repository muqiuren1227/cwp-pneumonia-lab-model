# Expected verification results

## Public 20-vector check

Tested with Node.js 20.20.2 and the locked artifacts in this archive:

| Quantity | Expected result |
|---|---:|
| Status | PASS |
| Cases | 20 |
| Fixed QC levels | 16 |
| Additional synthetic probes | 4 |
| Maximum predicted-risk difference | 2.7755575615628914e-17 |
| Maximum QC risk difference | 2.7755575615628914e-17 |
| Maximum SHAP additivity error | 2.7533531010703882e-14 |
| Maximum SHAP reference difference | 8.881784197001252e-16 |
| Allowed tolerance | 1e-12 |

`elapsedSeconds` is machine-dependent and is not a reproducibility target. Floating-point summation order or library/platform changes may produce tiny differences; they must remain below the stated tolerance.

## Reported original full-cohort check

The earlier restricted-data run reported:

- 1,446 predicted-risk comparisons; maximum absolute difference `1.1102230246251565e-16`;
- 16 QC levels; maximum QC difference `1.1102230246251565e-16`;
- 20 SHAP cases; maximum SHAP reference difference `8.881784197001252e-16`;
- maximum SHAP additivity error `1.1546319456101628e-14`.

This historical aggregate result is not presented as the output of the new public 20-vector fixture.

## Python locked-panel QC

Expected status: PASS, 16 levels, tolerance `1e-6`, maximum absolute deviation `1.1102230246251565e-16`, and frozen model SHA-256 `29d132b4d68ae3d9048011f4583cfc874e6654250a53714dea1bd20baaa2c5da`.
