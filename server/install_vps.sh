#!/usr/bin/env bash
# Устанавливает/обновляет приёмник заявок на VPS. Запускается по SSH из workflow.
# Никакие внешние CRM/Telegram не настраиваются: только локальный SQLite-приёмник.
set -euo pipefail

USER_NAME="dombay-leads"
if ! id -u "$USER_NAME" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir /var/lib/dombay-leads --shell /usr/sbin/nologin --no-create-home "$USER_NAME"
fi

install -d -o root -g root -m 755 /opt/dombay-leads
install -m 644 -o root -g root /tmp/dombay-lead_capture.py /opt/dombay-leads/lead_capture.py
install -d -o "$USER_NAME" -g "$USER_NAME" -m 750 /var/lib/dombay-leads
install -m 644 -o root -g root /tmp/dombay-leads.service /etc/systemd/system/dombay-leads.service
install -m 644 -o root -g root /tmp/dombay-leads.nginx.conf /etc/nginx/snippets/dombay-leads.conf

COMMON_CONF="/etc/nginx/snippets/rdevlp-common.conf"
INCLUDE_LINE="include /etc/nginx/snippets/dombay-leads.conf;"
if ! grep -qF "$INCLUDE_LINE" "$COMMON_CONF"; then
  cp -a "$COMMON_CONF" "$COMMON_CONF.bak-leads-$(date +%Y%m%d%H%M%S)"
  printf '\n# --- API формы «Оставить контакты» (site-2026) ---\n%s\n' "$INCLUDE_LINE" >> "$COMMON_CONF"
fi

systemctl daemon-reload
systemctl enable dombay-leads.service >/dev/null
systemctl restart dombay-leads.service
sleep 1
systemctl is-active --quiet dombay-leads.service
systemctl is-enabled --quiet dombay-leads.service
curl -fsS --max-time 5 http://127.0.0.1:8099/dombaydom/api/lead/health | grep -q '"service": "dombay-leads"'

nginx -t
systemctl reload nginx
sleep 1
curl -fsS --max-time 15 https://rdevlp.ru/dombaydom/api/lead/health | grep -q dombay-leads
echo LEAD_API_INSTALLED_OK
rm -f /tmp/dombay-lead_capture.py /tmp/dombay-leads.service /tmp/dombay-leads.nginx.conf /tmp/dombay-lead-install.sh
