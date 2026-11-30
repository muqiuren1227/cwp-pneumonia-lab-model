export type FeatureMeta = {
  name: string;
  label: string;
  unit: string;
  group: 'Biochemistry & proteins' | 'Lipids & lipoproteins' | 'Hematology';
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  missing: number;
};

export type ModelTree = {
  left: number[];
  right: number[];
  default: number[];
  feature: number[];
  threshold: number[];
  value: number[];
  weight: number[];
  missing: string[];
};

export type ModelExport = {
  modelName: string;
  version: string;
  features: string[];
  threshold: number;
  seed: number;
  nEstimators: number;
  trees: ModelTree[];
};

export type QcLevel = {
  id: string;
  scenario: string;
  expected: number;
  inputs: Array<number | null>;
};

export type DailyQcRecord = {
  day: number;
  id: string;
  expected: number;
  observed: number;
  deviation: number;
  status: string;
  incident: string | null;
};

export type ReferenceData = {
  title: string;
  subtitle: string;
  features: FeatureMeta[];
  qcLevels: QcLevel[];
  dailyLog: DailyQcRecord[];
  cohortHistogram: {
    bins: number;
    development: number[];
    validation: number[];
    nDevelopment: number;
    nValidation: number;
  };
  qcSummary: {
    tolerance: number;
    model_sha256: string;
    repeat_max_abs_deviation: number;
    uncontrolled_refit: { affected_levels: number; max_abs_deviation: number; classification_flips: number; flip_ids: string[] };
    days: number;
    baseline_days_in_control: number;
    incident_days_detected: number;
    incident_days: number[];
  };
  validationMetrics: {
    rocAuc: number;
    prAuc: number;
    sensitivity: number;
    specificity: number;
    threshold: number;
  };
};

export type PredictionResult = {
  risk: number;
  raw: number;
  baseValue: number;
  contributions: number[];
  values: Array<number | null>;
  missingCount: number;
  outOfRange: string[];
};
