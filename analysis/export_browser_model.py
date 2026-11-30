#!/usr/bin/env python3
"""Export the frozen LightGBM booster to the browser's dependency-free JSON format."""
from pathlib import Path
import argparse
import json

import joblib

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=ROOT / 'analysis/generated/lightgbm_browser.json')
args = parser.parse_args()
args.output.parent.mkdir(parents=True, exist_ok=True)

model = joblib.load(ROOT / 'model/frozen_lightgbm.joblib')
frozen = json.loads((ROOT / 'model/frozen_analysis.json').read_text())


def flatten_tree(tree):
    arrays = {key: [] for key in ['left', 'right', 'default', 'feature', 'threshold', 'value', 'weight', 'missing']}

    def visit(node):
        index = len(arrays['left'])
        for key in arrays:
            arrays[key].append(None)
        if 'leaf_value' in node:
            arrays['left'][index] = -1
            arrays['right'][index] = -1
            arrays['default'][index] = -1
            arrays['feature'][index] = -1
            arrays['threshold'][index] = 0.0
            arrays['value'][index] = float(node['leaf_value'])
            arrays['weight'][index] = float(node.get('leaf_count', node.get('leaf_weight', 0)))
            arrays['missing'][index] = 'None'
            return index
        left = visit(node['left_child'])
        right = visit(node['right_child'])
        arrays['left'][index] = left
        arrays['right'][index] = right
        arrays['default'][index] = left if node.get('default_left', True) else right
        arrays['feature'][index] = int(node['split_feature'])
        arrays['threshold'][index] = float(node['threshold'])
        arrays['weight'][index] = float(node.get('internal_count', node.get('internal_weight', 0)))
        arrays['missing'][index] = node.get('missing_type', 'None')
        left_weight, right_weight = arrays['weight'][left], arrays['weight'][right]
        arrays['value'][index] = (
            left_weight * arrays['value'][left] + right_weight * arrays['value'][right]
        ) / (left_weight + right_weight)
        return index

    visit(tree['tree_structure'])
    return arrays


booster = model.booster_.dump_model()
exported = {
    'modelName': 'LightGBM',
    'version': booster.get('version'),
    'features': frozen['features'],
    'threshold': frozen['threshold'],
    'seed': frozen['random_seed'],
    'nEstimators': len(booster['tree_info']),
    'trees': [flatten_tree(tree) for tree in booster['tree_info']],
}
args.output.write_text(json.dumps(exported, ensure_ascii=False, separators=(',', ':')))
archived = json.loads((ROOT / 'model/lightgbm_browser.json').read_text())
if exported != archived:
    raise RuntimeError('Exported browser model differs structurally from the locked public JSON artifact.')
print(f"Exported {exported['nEstimators']} trees and {len(exported['features'])} features to {args.output}")
print('Structural comparison with model/lightgbm_browser.json: PASS')
