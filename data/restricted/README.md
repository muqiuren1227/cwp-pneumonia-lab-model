# Restricted data directory / 受限数据目录

Place approved local copies here only when running the full analysis:

- `development.xlsx`: wards 3 and 17; 1,143 admissions; 143 pneumonia events.
- `validation.xlsx`: ward 4; 303 admissions; 62 pneumonia events.

This directory is intentionally empty in the public archive. Its contents are
excluded by `.gitignore`. Do not commit Excel files, admission-level predictions,
SHAP matrices, browser exports, screenshots containing patient information, or
browser local-storage dumps.

仅在获得伦理和机构许可后，将本地受限数据放在此目录。公开压缩包不包含上述数据，
该目录已被版本控制排除。请勿提交患者级文件、网页导出、含患者信息的截图或浏览器本地存储。
