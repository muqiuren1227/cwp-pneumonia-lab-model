# Locked-output algorithm QC

Run from the repository root:

```bash
python3 qc/run_locked_qc.py
```

The script loads the frozen model, evaluates the 16 fixed vectors, and compares observed risk scores with locked targets using `|difference| <= 1e-6`. It writes a 16-row result CSV and a JSON summary under `qc/results/` (git-ignored).

Expected result: all 16 levels pass; maximum absolute difference `1.1102230246251565e-16` in the tested environment.

## Panel composition

- QC01–QC08: approved de-identified fixed real-case vectors used solely for algorithm QC;
- QC09–QC16: synthetic probes covering cohort medians, threshold-adjacent outputs, extreme profiles, and missing-data patterns;
- no names, record numbers, dates, hospital identifiers, or other direct patient identifiers are included;
- `model_sha256` is a file-integrity fingerprint, not a password or credential.

QC verifies numerical implementation drift. It does not demonstrate clinical effectiveness, prospective monitoring, or deployment in a real laboratory information system.

## 中文

该目录用于固定输入、固定目标和固定容差的算法QC。公开QC真实病例仅为经批准的去标识固定向量，不披露患者身份。运行结果保存在本地且默认不入库；QC仅证明数值实现是否偏离冻结目标，不代表真实LIS运行或临床结局改善。
