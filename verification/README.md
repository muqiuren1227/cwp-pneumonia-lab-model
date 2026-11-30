# Numerical verification

## Public verification — runs without restricted data

```bash
# Optional: regenerate Python references from the frozen model
python3 verification/prepare_public_reference.py

# Verify the JavaScript engine against the archived public Python references
node verification/run_public_verification.mjs
```

The fixture contains the 16 fixed QC levels plus four synthetic probes derived only from aggregate feature summaries. The check covers:

1. browser/Node.js predicted-risk agreement for all 20 vectors;
2. agreement for all 16 locked QC levels;
3. SHAP additivity (`base value + 63 contributions = raw decision score`);
4. browser/Node.js SHAP agreement with Python LightGBM `pred_contrib=True` references.

The command fails with a nonzero exit status if any difference exceeds `1e-12`. Results are written to `results/public_validation_summary.json`.

## Full-cohort verification — restricted local data only

The reported full-cohort check covered all 1,446 admissions for predicted risk and 20 selected admissions for SHAP. Its aggregate reported result is preserved in `results/reported_full_cohort_validation_summary.json`; the admission-level inputs and references are not public.

With approved local data:

```bash
python3 verification/prepare_restricted_reference.py \
  --development /private/path/development.xlsx \
  --validation /private/path/validation.xlsx

node verification/run_restricted_cohort_verification.mjs
```

Generated files default to `restricted/generated/`, which is git-ignored. Do not move them into a public fixture directory.

## 中文

公开测试不需要原始数据，直接运行 `node verification/run_public_verification.mjs` 即可检查20个固定公开向量。完整1,446例复核需要受限数据，其生成目录已排除版本控制，不能将生成的患者级文件提交到仓库。
