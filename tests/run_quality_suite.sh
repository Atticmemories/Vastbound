#!/usr/bin/env bash
# Internal QA only. Passing this suite is not a public-release certification.
set -euo pipefail
cd "$(dirname "$0")/.."
python build_one_file.py
python build_site.py
for f in tests/*.test.mjs; do
  printf '\n[DOMAIN/STORAGE] %s\n' "$f"
  node "$f"
done
python tests/test_rawg_gateway.py
for f in tests/browser_*.py; do
  printf '\n[CHROMIUM] %s\n' "$f"
  python "$f"
done
node --check src/app.mjs
node --check src/core.mjs
node --check src/storage.mjs
node --check src/backup.mjs
python - <<'PY'
from pathlib import Path
root=Path('.')
assert (root/'site/src/backup.mjs').exists()
assert "'./src/backup.mjs'" in (root/'site/sw.js').read_text()
assert 'const BACKUP_KIND' in (root/'Vastbound-Open-Me.html').read_text()
print('PASS: standalone and site build include backup module and service-worker allowlist')
PY
