# Research-use browser prototype

A local React/TypeScript/Vite implementation of the frozen LightGBM model, exact case-level tree-path-dependent SHAP, fixed-input algorithm QC, and a 90-day simulation replay.

## Requirements

- Node.js `>=20.19.0 <23` (tested with `20.20.2`)
- npm `11.19.0` used for the tested lockfile

## Install, build, and run

From the repository root:

```bash
npm --prefix browser ci
npm --prefix browser run build
npm --prefix browser run dev
```

Open the local address printed by Vite. `browser/dist/` contains the production build after the build command. No third-party short link, external model service, account, API key, or backend is required for inference.

## Privacy and scope

The public `src/data/reference.json` contains aggregate feature summaries, 30-bin cohort histogram counts, fixed QC materials, and aggregate validation metrics. It does not contain the 1,446 admission-level risk scores or outcome arrays.

Manual QC history is stored only in the current browser's local storage. Do not upload browser exports, local-storage dumps, or screenshots containing identifiable information. For public demonstration, use the fixed QC scenarios.

This is a deployment and numerical-reproduction prototype accompanying a retrospective study. It is not a live LIS installation, prospective clinical evaluation, or evidence of improved clinical outcomes.

## 中文

这是一个可离线构建的研究用网页原型，不依赖临时短链或外部模型服务。公开数据仅含汇总直方图、固定QC输入和模拟材料，不含全队列逐条预测与结局。网页本地QC记录和CSV导出不应上传到公开仓库；公开演示请使用固定QC场景。
