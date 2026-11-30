import type { ModelExport } from '../types';

export declare function isMissing(value: unknown): boolean;
export declare function predictRaw(model: ModelExport, x: Array<number | null>): number;
export declare function riskFromRaw(raw: number): number;
export declare function predictRisk(model: ModelExport, x: Array<number | null>): number;
export declare function explainRaw(model: ModelExport, x: Array<number | null>): {
  baseValue: number;
  contributions: number[];
  raw: number;
};
export declare function formatRisk(value: number): string;
