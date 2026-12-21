#!/bin/bash
# Устанавливает короткие адреса /3dplan и /investor на VPS (идемпотентно).
set -euo pipefail
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
SNIP_SRC="$SRC_DIR/dombay-experiments.nginx.conf"
SNIP_DST=/etc/nginx/snippets/dombay-experiments.conf
COMMON=/etc/nginx/snippets/rdevlp-common.conf
INCLUDE="include /etc/nginx/snippets/dombay-experiments.conf;"
install -m 644 "$SNIP_SRC" "$SNIP_DST"
if ! grep -Fq "$INCLUDE" "$COMMON"; then
  STAMP=$(date +%Y%m%d-%H%M%S)
  cp -a "$COMMON" "$COMMON.bak-experiments-$STAMP"
  python3 - "$COMMON" "$INCLUDE" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1]); inc = sys.argv[2]
s = p.read_text(encoding="utf-8")
if inc not in s:
    marker = "\n# --- API формы «Оставить контакты» (site-2026) ---\n"
    block = "\n# --- Короткие экспериментальные адреса (site-2026) ---\n" + inc + "\n"
    if marker not in s:
        raise SystemExit("marker not found: " + marker.strip())
    s = s.replace(marker, block + marker, 1)
    p.write_text(s, encoding="utf-8")
PY
fi
nginx -t
systemctl reload nginx
echo EXPERIMENTS_NGINX_OK
