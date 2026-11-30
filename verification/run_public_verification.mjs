#!/usr/bin/env node
/** Verify browser inference and tree-path-dependent SHAP against public Python references. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { predictRisk, predictRaw, explainRaw } from '../browser/src/lib/lightgbm.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const model = JSON.parse(fs.readFileSync(path.join(root, 'model/lightgbm_browser.json'), 'utf8'));
const fixture = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/public_python_reference.json'), 'utf8'));
if (JSON.stringify(model.features) !== JSON.stringify(fixture.featureOrder)) {
  throw new Error('Feature order differs between the browser model and public reference fixture.');
}

const start = Date.now();
let maxRiskScoreDifference = 0;
let maxQcRiskDifference = 0;
let maxShapAdditivityError = 0;
let maxShapReferenceDifference = 0;
let maxRiskCase = '';
let maxShapCase = '';
for (const [index, testCase] of fixture.cases.entries()) {
  const risk = predictRisk(model, testCase.inputs);
  const riskDifference = Math.abs(risk - testCase.expectedRisk);
  if (riskDifference > maxRiskScoreDifference) {
    maxRiskScoreDifference = riskDifference;
    maxRiskCase = testCase.id;
  }
  if (index < 16) maxQcRiskDifference = Math.max(maxQcRiskDifference, riskDifference);

  const raw = predictRaw(model, testCase.inputs);
  const explanation = explainRaw(model, testCase.inputs);
  maxShapAdditivityError = Math.max(maxShapAdditivityError, Math.abs(raw - explanation.raw));
  let caseDifference = Math.abs(explanation.baseValue - testCase.expectedBaseValue);
  for (let j = 0; j < model.features.length; j += 1) {
    caseDifference = Math.max(
      caseDifference,
      Math.abs(explanation.contributions[j] - testCase.expectedContributions[j]),
    );
  }
  if (caseDifference > maxShapReferenceDifference) {
    maxShapReferenceDifference = caseDifference;
    maxShapCase = testCase.id;
  }
}

const tolerance = 1e-12;
const summary = {
  status: maxRiskScoreDifference <= tolerance
    && maxShapAdditivityError <= tolerance
    && maxShapReferenceDifference <= tolerance ? 'PASS' : 'FAIL',
  cases: fixture.cases.length,
  qcLevels: 16,
  syntheticProbes: 4,
  maxRiskScoreDifference,
  maxRiskCase,
  maxQcRiskDifference,
  shapCases: fixture.cases.length,
  maxShapAdditivityError,
  maxShapReferenceDifference,
  maxShapCase,
  numericalTolerance: tolerance,
  elapsedSeconds: (Date.now() - start) / 1000,
};
const output = path.join(here, 'results/public_validation_summary.json');
fs.writeFileSync(output, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
if (summary.status !== 'PASS') process.exitCode = 1;
