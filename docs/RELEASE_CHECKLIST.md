# GitHub/GitLab and Zenodo release checklist

## A. Author decisions

- [ ] Approve the archive scope and the seven de-identified real-case QC vectors for public release.
- [ ] Choose license terms; replace `LICENSE_DECISION_REQUIRED.md` with approved license file(s).
- [ ] Complete the approved author list and ORCIDs in `CITATION.cff`.
- [ ] Decide whether the genuine original protocol can be deposited; see `PROTOCOL_STATUS.md`.
- [ ] Confirm that the manuscript's Data availability wording matches the actual public/restricted boundary.

## B. Privacy and secret review

- [ ] No original Excel/CSV admission database is staged.
- [ ] No `.npy`/`.npz` admission-level predictions, OOF arrays, or SHAP matrices are staged.
- [ ] No patient-containing screenshot, browser CSV export, local-storage dump, or QC history is included.
- [ ] No password, account, token, API key, `.env`, private key, or credential is included.
- [ ] No absolute local path such as `/mnt/...` remains in executable defaults or public metadata.
- [ ] Run `git status --ignored` and inspect both staged and ignored files.

## C. Clean-checkout verification

```bash
npm --prefix browser ci
npm --prefix browser run build
node verification/run_public_verification.mjs
python3 -m pip install -r analysis/requirements-core.txt
python3 qc/run_locked_qc.py
python3 simulation/run_90day_qc_simulation.py
python3 analysis/export_browser_model.py
```

- [ ] Browser build succeeds.
- [ ] Public numerical verification reports PASS.
- [ ] Sixteen QC levels pass at tolerance `1e-6`.
- [ ] Simulation returns 1,440 rows, 83 unaffected days, and detected days 66–72.
- [ ] Frozen model SHA-256 matches `model/SHA256SUMS.txt`.

## D. GitHub/GitLab

1. Create an empty repository; the suggested name is `cwp-pneumonia-lab-model`.
2. Upload or push the **contents** of this directory, including hidden files `.gitignore` and `.github/`.
3. Do not add `node_modules`, `dist`, generated restricted outputs, or local data.
4. Confirm that the automatic public-verification workflow passes, if GitHub Actions is enabled.
5. Add the real repository URL to `CITATION.cff` and the manuscript archive statement.
6. Create a release/tag such as `v1.0.0` only after the checks pass.

## E. Zenodo

1. Link the actual repository to Zenodo and create a release, or upload the reviewed ZIP manually.
2. Confirm authors, title, version, license, keywords, and related manuscript identifiers.
3. Publish the immutable version and obtain its DOI.
4. Add the real **version DOI** to `CITATION.cff` and cite it in the manuscript Data availability statement.
5. Optionally record the concept DOI for the project family; do not use it as a substitute when citing this exact version.
6. If a separate interactive website is offered, treat it only as a convenience entry point, not as the archival record.

## 中文简版

先由作者确认许可证、完整作者名单和公开范围，再在干净目录重跑公开测试。上传时应包含仓库内的全部源代码及隐藏配置，但不要上传原始数据、患者级结果、`node_modules`、构建目录或任何凭证。GitHub/GitLab Release用于发布版本，Zenodo用于固定该版本并生成DOI；正文引用优先填写真实的版本DOI。
