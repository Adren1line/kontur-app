#!/bin/sh
# Обновление сервера вместе с выпуском программы (в ВМ, от root): sudo kontur-update <архив-выпуска.tar.gz | папка-выпуска>
# Данные (/var/lib/kontur), пользователи, сертификаты и настройки не затрагиваются. Перед заменой делается копия базы.
set -eu
src=${1:?архив выпуска (.tar.gz) или папка с server/ и dist/}
[ "$(id -u)" = 0 ] || { echo "Запустите от root: sudo kontur-update $src"; exit 1; }
tmp=""
if [ -f "$src" ]; then tmp=$(mktemp -d); tar -xzf "$src" -C "$tmp"; src=$(dirname "$(find "$tmp" -maxdepth 3 -path '*/server/index.js' | head -1)")/..; fi
[ -f "$src/server/index.js" ] && [ -f "$src/dist/kontur-offline.html" ] || { echo "В выпуске нет server/ и dist/"; exit 1; }
systemctl start kontur-backup.service 2>/dev/null || true
sh "$src/server/install/install.sh" --no-tls >/dev/null
[ -n "$tmp" ] && rm -rf "$tmp"
if [ -f /etc/kontur/tls/server.pem ] && ! openssl x509 -checkend $((30*86400)) -noout -in /etc/kontur/tls/server.pem >/dev/null; then
  echo "ВНИМАНИЕ: сертификат сервера истекает меньше чем через 30 дней: удалите /etc/kontur/tls/server.* и запустите install.sh заново (корневой сертификат на устройствах менять не нужно)."
fi
systemctl restart kontur.service
sleep 1
systemctl is-active --quiet kontur.service && echo "Обновлено, служба работает." || { echo "Служба не запустилась: journalctl -u kontur -n 30"; exit 1; }
