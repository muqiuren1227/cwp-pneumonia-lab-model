// Browser implementation of numerical LightGBM inference and tree-path-dependent SHAP.
// Missing values are represented by null/undefined/NaN.

export function isMissing(value) {
  return value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value));
}

function chooseChild(tree, nodeIndex, x) {
  const feature = tree.feature[nodeIndex];
  const value = x[feature];
  const missingType = tree.missing[nodeIndex];
  if (isMissing(value) && missingType !== 'None') return tree.default[nodeIndex];
  const numericValue = isMissing(value) ? 0 : value;
  return numericValue <= tree.threshold[nodeIndex] ? tree.left[nodeIndex] : tree.right[nodeIndex];
}

export function predictRaw(model, x) {
  let raw = 0;
  for (const tree of model.trees) {
    let node = 0;
    while (tree.right[node] !== -1) node = chooseChild(tree, node, x);
    raw += tree.value[node];
  }
  return raw;
}

export function riskFromRaw(raw) {
  if (raw >= 0) {
    const z = Math.exp(-raw);
    return 1 / (1 + z);
  }
  const z = Math.exp(raw);
  return z / (1 + z);
}

export function predictRisk(model, x) {
  return riskFromRaw(predictRaw(model, x));
}

function extendPath(features, zeros, ones, weights, depth, zeroFraction, oneFraction, featureIndex) {
  features[depth] = featureIndex;
  zeros[depth] = zeroFraction;
  ones[depth] = oneFraction;
  weights[depth] = depth === 0 ? 1 : 0;
  for (let i = depth - 1; i >= 0; i -= 1) {
    weights[i + 1] += oneFraction * weights[i] * (i + 1) / (depth + 1);
    weights[i] = zeroFraction * weights[i] * (depth - i) / (depth + 1);
  }
}

function unwindPath(features, zeros, ones, weights, depth, pathIndex) {
  const oneFraction = ones[pathIndex];
  const zeroFraction = zeros[pathIndex];
  let nextOnePortion = weights[depth];
  for (let i = depth - 1; i >= 0; i -= 1) {
    if (oneFraction !== 0) {
      const tmp = weights[i];
      weights[i] = nextOnePortion * (depth + 1) / ((i + 1) * oneFraction);
      nextOnePortion = tmp - weights[i] * zeroFraction * (depth - i) / (depth + 1);
    } else {
      weights[i] = weights[i] * (depth + 1) / (zeroFraction * (depth - i));
    }
  }
  for (let i = pathIndex; i < depth; i += 1) {
    features[i] = features[i + 1];
    zeros[i] = zeros[i + 1];
    ones[i] = ones[i + 1];
  }
}

function unwoundPathSum(zeros, ones, weights, depth, pathIndex) {
  const oneFraction = ones[pathIndex];
  const zeroFraction = zeros[pathIndex];
  let nextOnePortion = weights[depth];
  let total = 0;
  for (let i = depth - 1; i >= 0; i -= 1) {
    if (oneFraction !== 0) {
      const tmp = nextOnePortion * (depth + 1) / ((i + 1) * oneFraction);
      total += tmp;
      nextOnePortion = weights[i] - tmp * zeroFraction * (depth - i) / (depth + 1);
    } else {
      total += (weights[i] / zeroFraction) / ((depth - i) / (depth + 1));
    }
  }
  return total;
}

function recurse(tree, x, phi, nodeIndex, depth, parentFeatures, parentZeros, parentOnes, parentWeights,
  parentZeroFraction, parentOneFraction, parentFeatureIndex) {
  const features = new Array(parentFeatures.length);
  const zeros = new Array(parentZeros.length);
  const ones = new Array(parentOnes.length);
  const weights = new Array(parentWeights.length);
  for (let i = 0; i <= depth; i += 1) {
    features[i] = parentFeatures[i];
    zeros[i] = parentZeros[i];
    ones[i] = parentOnes[i];
    weights[i] = parentWeights[i];
  }
  extendPath(features, zeros, ones, weights, depth, parentZeroFraction, parentOneFraction, parentFeatureIndex);

  const splitFeature = tree.feature[nodeIndex];
  if (tree.right[nodeIndex] === -1) {
    for (let i = 1; i <= depth; i += 1) {
      const w = unwoundPathSum(zeros, ones, weights, depth, i);
      phi[features[i]] += w * (ones[i] - zeros[i]) * tree.value[nodeIndex];
    }
    return;
  }

  const hotIndex = chooseChild(tree, nodeIndex, x);
  const coldIndex = hotIndex === tree.left[nodeIndex] ? tree.right[nodeIndex] : tree.left[nodeIndex];
  const w = tree.weight[nodeIndex];
  const hotZeroFraction = tree.weight[hotIndex] / w;
  const coldZeroFraction = tree.weight[coldIndex] / w;
  let incomingZeroFraction = 1;
  let incomingOneFraction = 1;
  let pathIndex = 0;
  while (pathIndex <= depth && features[pathIndex] !== splitFeature) pathIndex += 1;
  let nextDepth = depth;
  if (pathIndex !== depth + 1) {
    incomingZeroFraction = zeros[pathIndex];
    incomingOneFraction = ones[pathIndex];
    unwindPath(features, zeros, ones, weights, nextDepth, pathIndex);
    nextDepth -= 1;
  }

  recurse(tree, x, phi, hotIndex, nextDepth + 1, features, zeros, ones, weights,
    hotZeroFraction * incomingZeroFraction, incomingOneFraction, splitFeature);
  recurse(tree, x, phi, coldIndex, nextDepth + 1, features, zeros, ones, weights,
    coldZeroFraction * incomingZeroFraction, 0, splitFeature);
}

export function explainRaw(model, x) {
  const contributions = new Array(model.features.length).fill(0);
  let baseValue = 0;
  for (const tree of model.trees) {
    baseValue += tree.value[0];
    let maxDepth = 0;
    for (let i = 0; i < tree.left.length; i += 1) {
      if (tree.right[i] !== -1) {
        const d1 = tree.left[i] === -1 ? 0 : 1;
        maxDepth = Math.max(maxDepth, d1 + 1);
      }
    }
    const size = Math.max(80, maxDepth + 4);
    recurse(tree, x, contributions, 0, 0,
      new Array(size).fill(0), new Array(size).fill(0), new Array(size).fill(0), new Array(size).fill(0),
      1, 1, -1);
  }
  return { baseValue, contributions, raw: baseValue + contributions.reduce((a, b) => a + b, 0) };
}

export function formatRisk(value) {
  if (value < 0.0001) return value.toExponential(2);
  return value.toFixed(6);
}
