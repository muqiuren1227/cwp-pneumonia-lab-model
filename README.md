# CWP pneumonia laboratory-model reproducibility archive

Repository candidate name: `cwp-pneumonia-lab-model`  
Archive version: `1.0.0`  
Assembly date: `2026-11-30`

Associated manuscript: **Development and cross-campus validation of an interpretable machine-learning model using routine laboratory measurements to identify pneumonia in coal workers’ pneumoconiosis**

This archive contains the frozen LightGBM model, research-use browser source code, fixed-input numerical verification, algorithm QC, a 90-day fault-replay simulation, aggregate scenario results, and executable restricted-data analysis workflows. It does **not** contain the original 1,446-admission database or direct patient identifiers.

## What can be tested immediately

Requirements: Python 3.12 and Node.js `>=20.19 <23`.

```bash
# 1. Build the browser prototype
npm --prefix browser ci
npm --prefix browser run build

# 2. Check browser/Node risk scores and SHAP on 20 fixed public vectors
node verification/run_public_verification.mjs

# 3. Install the public Python dependencies
python3 -m pip install -r analysis/requirements-core.txt

# 4. Run the 16-level locked-output QC panel
python3 qc/run_locked_qc.py

# 5. Reproduce the 90-day simulation and seven-day fault detection
python3 simulation/run_90day_qc_simulation.py

# 6. Re-export the public browser model and compare its structure
python3 analysis/export_browser_model.py
```

The public checks passed during archive assembly. See `REPRODUCIBILITY.md`, `verification/expected_results.md`, and `verification/results/repository_test_summary.json`.

To use the interactive prototype locally:

```bash
npm --prefix browser run dev
```

## Restricted-data analyses

The complete model-development, cross-campus, SHAP, and scenario workflows are included but require ethically approved local data. Input contracts and commands are in `data/README.md` and `analysis/README.md`.

- Development: wards 3 and 17, 1,143 admissions, 143 pneumonia events.
- Final cross-campus evaluation: ward 4, 303 admissions, 62 pneumonia events.
- Ward 4 is not used for tuning, model selection, threshold selection, recalibration, or scenario recommendation.
- Scenario analyses use only the development cohort and are exploratory.
- The frozen model has 63 continuous laboratory inputs, 400 trees, and threshold `0.0601955157147423`.
- Model outputs are called predicted risk or risk score.

## Repository map

```text
browser/        Research-use browser source and public aggregate reference data
model/          Frozen model, browser trees, schema, fold selections, performance
analysis/       Restricted-data workflows, SHAP, browser export, requirements
verification/   Public and restricted numerical verification scripts and results
qc/             Sixteen fixed QC levels, inputs, targets, and QC runner
simulation/     Ninety-day replay, archived fault outputs, expected aggregate log
scenario/       Development-only protocol, aggregate results, executable workflow
data/           Data contract, access statement, empty restricted-data directory
docs/           Archive, release, protocol-status, and Zenodo guidance
```

## Privacy and scope

Do not upload original Excel files, identifiable patient information, admission-level predictions or SHAP matrices, browser CSV exports, local-storage dumps, patient-containing screenshots, credentials, `.env` files, tokens, or API keys. Generated restricted-data directories are excluded by `.gitignore`.

The browser and QC materials demonstrate deployment implementation, numerical reproduction, and simulated fault detection. They do not establish improved clinical outcomes, a real LIS installation, or prospective clinical use. Cross-campus validation is not independent multicenter external validation.

## Before public release or Zenodo archiving

1. Read `LICENSE_DECISION_REQUIRED.md` and choose an appropriate license with all authors/institution.
2. Complete the full author list and identifiers in `CITATION.cff`.
3. Add the real GitHub/GitLab repository URL and released version DOI; do not invent either.
4. Review `docs/PROTOCOL_STATUS.md`; do not substitute the manuscript for an original protocol.
5. Follow `docs/RELEASE_CHECKLIST.md`, inspect staged files, and rerun the public tests on a clean checkout.
6. Cite the Zenodo **version DOI** for this fixed archive; a concept DOI may be used for the project family.

## 中文快速说明

这个压缩包已经按候选GitHub/GitLab仓库整理，公开部分可直接测试网页构建、20个固定向量的风险评分与SHAP复核、16水平算法QC、90天故障回放和浏览器模型导出。完整临床分析代码也已保留，但需要经伦理和机构批准的本地受限数据。

公开包不含原始患者数据库、逐条住院预测或结局数组。请勿上传原始Excel、患者级结果、网页导出、含患者信息的截图、浏览器本地存储或任何凭证。网页和QC仅用于部署实现、数值复现和模拟故障检测，不代表真实LIS部署或临床结局改善。

正式公开前仍需作者完成许可证选择、补全作者名单、填写真实仓库地址和DOI，并按 `docs/RELEASE_CHECKLIST.md` 检查。Zenodo固定版本引用优先使用版本DOI。
