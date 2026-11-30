#!/usr/bin/env python3
"""Generate public Python reference outputs for 16 QC levels and 4 synthetic probes.

No admission-level data are read or written. The seven de-identified real-case QC
vectors are already part of the approved fixed QC panel; all other vectors are
synthetic or derived from aggregate feature summaries.
"""
from pathlib import Path
import json

import joblib
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
reference = json.loads((ROOT / "browser/src/data/reference.json").read_text())
features = reference["features"]
feature_names = [item["name"] for item in features]
model = joblib.load(ROOT / "model/frozen_lightgbm.joblib")

cases = [
    {"id": level["id"], "inputs": level["inputs"]}
    for level in reference["qcLevels"]
]

def synthetic_case(case_id, values):
    assert len(values) == len(feature_names)
    return {"id": case_id, "inputs": values}

cases.append(synthetic_case(
    "PUB17",
    [None if index % 4 == 0 else item["median"] for index, item in enumerate(features)],
))
cases.append(synthetic_case("PUB18", [item["q1"] for item in features]))
cases.append(synthetic_case("PUB19", [item["q3"] for item in features]))
cases.append(synthetic_case(
    "PUB20",
    [item["min"] if index % 2 == 0 else item["max"] for index, item in enumerate(features)],
))
assert len(cases) == 20

matrix = np.asarray(
    [[np.nan if value is None else value for value in case["inputs"]] for case in cases],
    dtype=float,
)
risk = model.predict_proba(matrix)[:, 1]
contributions = model.booster_.predict(matrix, pred_contrib=True)
assert contributions.shape == (20, 64)

for index, case in enumerate(cases):
    case["expectedRisk"] = float(risk[index])
    case["expectedBaseValue"] = float(contributions[index, -1])
    case["expectedContributions"] = [float(value) for value in contributions[index, :-1]]

payload = {
    "description": "Public fixed inputs and Python LightGBM reference outputs; 16 QC levels plus 4 synthetic probes.",
    "featureOrder": feature_names,
    "cases": cases,
}
out = ROOT / "verification/fixtures/public_python_reference.json"
out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
print(f"Wrote {out.relative_to(ROOT)} with {len(cases)} public cases")
