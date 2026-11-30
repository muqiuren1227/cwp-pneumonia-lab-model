#!/usr/bin/env node
/** Full-cohort browser verification using locally generated restricted references. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { predictRisk, predictRaw, explainRaw } from '../browser/src/lib/lightgbm.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const inputDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(here, 'restricted/generated');
const required = ['all_inputs.json', 'python_risk_scores.npy', 'python_contributions.npy'];
for (const name of required) {
  if (!fs.existsSync(path.join(inputDir, name))) {
    throw new Error(`Missing ${path.join(inputDir, name)}. Run prepare_restricted_reference.py with approved local data first.`);
  }
}

function readNpyFloat64(file) {
  const buffer = fs.readFileSync(file);
  if (buffer.toString('ascii', 1, 6) !== 'NUMPY') throw new Error(`Invalid NPY file: ${file}`);
  const major = buffer[6];
  const headerLength = major === 1 ? buffer.readUInt16LE(8) : buffer.readUInt32LE(8);
  const start = major === 1 ? 10 + headerLength : 12 + headerLength;
  const values = [];
  for (let index = start; index < buffer.length; index += 8) values.push(buffer.readDoubleLE(index));
  return values;
}

const model = JSON.parse(fs.readFileSync(path.join(root, 'model/lightgbm_browser.json'), 'utf8'));
const inputs = JSON.parse(fs.readFileSync(path.join(inputDir, 'all_inputs.json'), 'utf8')).data;
const expected = readNpyFloat64(path.join(inputDir, 'python_risk_scores.npy'));
const contributions = readNpyFloat64(path.join(inputDir, 'python_contributions.npy'));
if (inputs.length !== 1446 || expected.length !== 1446 || contributions.length !== 1446 * 64) {
  throw new Error('Expected 1,446 admissions and a 1,446 × 64 contribution matrix.');
}
const checkIndices = [...new Set([0, 1, 2, 3, 4, 5, 10, 20, 50, 100, 200, 400, 600, 800, 1000, 1142, 1143, 1200, 1300, 1445])];
let maxRiskScoreDifference = 0;
let maxRiskScoreDifferenceIndex = -1;
let maxShapAdditivityError = 0;
let maxShapReferenceDifference = 0;
const start = Date.now();
for (let index = 0; index < inputs.length; index += 1) {
  const difference = Math.abs(predictRisk(model, inputs[index]) - expected[index]);
  if (difference > maxRiskScoreDifference) {
    maxRiskScoreDifference = difference;
    maxRiskScoreDifferenceIndex = index;
  }
}
for (const index of checkIndices) {
  const raw = predictRaw(model, inputs[index]);
  const explanation = explainRaw(model, inputs[index]);
  maxShapAdditivityError = Math.max(maxShapAdditivityError, Math.abs(raw - explanation.raw));
  for (let j = 0; j < 64; j += 1) {
    const observed = j === 63 ? explanation.baseValue : explanation.contributions[j];
    maxShapReferenceDifference = Math.max(
      maxShapReferenceDifference,
      Math.abs(observed - contributions[index * 64 + j]),
    );
  }
}
const summary = {
  cases: inputs.length,
  maxRiskScoreDifference,
  maxRiskScoreDifferenceIndex,
  shapCases: checkIndices.length,
  maxShapAdditivityError,
  maxShapReferenceDifference,
  elapsedSeconds: (Date.now() - start) / 1000,
};
const output = path.join(inputDir, 'restricted_validation_summary.json');
fs.writeFileSync(output, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
console.log(`Private result written to ${output}; do not commit it.`);
