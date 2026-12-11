#!/bin/sh
# Установка сервера совместной работы Контура в ВМ с Ubuntu Server 22.04 / 24.04 (запускать от root, ВНУТРИ ВМ).
# usage: sudo sh install.sh [--no-tls] [--backup-dir /mnt/share/kontur]
# Запускается из распакованного архива выпуска: рядом должны лежать server/ и dist/ (этот файл — server/install/install.sh).
# Что делает: ставит Node 22 (если нет Node 22.5+), создаёт пользователя kontur, кладёт программу в /opt/kontur, данные в /var/lib/kontur,
# настройки в /etc/kontur/kontur.env, службу kontur (автозапуск), ночную копию (kontur-backup.timer), сертификат для HTTPS (если не --no-tls),
# правило брандмауэра только для домашней сети. Порты наружу не пробрасывает. Повторный запуск = обновление (данные и пароли не трогаются).
set -eu
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd)
tls=1; backup=""
while [ $# -gt 0 ]; do case "$1" in --no-tls) tls=0;; --backup-dir) backup=${2:?папка}; shift;; *) echo "неизвестный ключ $1"; exit 2;; esac; shift; done
[ "$(id -u)" = 0 ] || { echo "Запустите от root: sudo sh $0"; exit 1; }
[ -f "$root/server/index.js" ] && [ -f "$root/dist/kontur-offline.html" ] || { echo "Нет server/ или dist/ рядом со скриптом. Распакуйте архив выпуска целиком."; exit 1; }

node_ok() { command -v node >/dev/null 2>&1 && node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)'; }
if ! node_ok; then
  echo "Ставлю Node 22 (нужна сеть в ВМ один раз; без неё — положите Node с nodejs.org в /usr/local)..."
  apt-get update -qq && apt-get install -y -qq ca-certificates curl gnupg openssl >/dev/null
  curl -fsSL https://deb.nodesource.com/setup_22.x | sh - >/dev/null && apt-get install -y -qq nodejs >/dev/null
  node_ok || { echo "Не удалось поставить Node 22.5+"; exit 1; }
fi
command -v openssl >/dev/null || apt-get install -y -qq openssl >/dev/null

id kontur >/dev/null 2>&1 || useradd --system --home /var/lib/kontur --shell /usr/sbin/nologin kontur
mkdir -p /opt/kontur /var/lib/kontur /etc/kontur
rm -rf /opt/kontur/server /opt/kontur/dist
cp -a "$root/server" /opt/kontur/server
cp -a "$root/dist" /opt/kontur/dist
rm -rf /opt/kontur/server/test /opt/kontur/server/data
chown -R root:root /opt/kontur; chown -R kontur:kontur /var/lib/kontur; chmod 750 /var/lib/kontur

ip=$(hostname -I | awk '{print $1}'); port=8080
if [ ! -f /etc/kontur/kontur.env ]; then
  { echo "KONTUR_HOST=0.0.0.0"; echo "KONTUR_PORT=$port"; echo "KONTUR_DATA=/var/lib/kontur"; echo "KONTUR_DIST=/opt/kontur/dist"
    [ -n "$backup" ] && echo "KONTUR_BACKUP_DIR=$backup"; echo "KONTUR_BACKUP_KEEP=14"; } > /etc/kontur/kontur.env
  chmod 640 /etc/kontur/kontur.env; chgrp kontur /etc/kontur/kontur.env
fi
scheme=http
if [ "$tls" = 1 ]; then
  [ -f /etc/kontur/tls/server.pem ] || sh /opt/kontur/server/install/make-cert.sh /etc/kontur/tls "$ip" kontur.local kontur
  chgrp kontur /etc/kontur/tls; chmod 750 /etc/kontur/tls  # папка: root:kontur; root-ca.key остаётся 600 root, server.key 640 root:kontur
  grep -q KONTUR_TLS_CERT /etc/kontur/kontur.env || printf 'KONTUR_TLS_CERT=/etc/kontur/tls/server.pem\nKONTUR_TLS_KEY=/etc/kontur/tls/server.key\n' >> /etc/kontur/kontur.env
  scheme=https
fi
cp /opt/kontur/server/install/kontur.service /opt/kontur/server/install/kontur-backup.service /opt/kontur/server/install/kontur-backup.timer /etc/systemd/system/
printf '#!/bin/sh\nexec sh /opt/kontur/server/install/update.sh "$@"\n' > /usr/local/bin/kontur-update; chmod 755 /usr/local/bin/kontur-update
cat > /usr/local/bin/kontur-admin <<'ADM'
#!/bin/sh
# управление пользователями и копиями: kontur-admin user add|list|passwd|disable|enable ... / kontur-admin backup <папка>
set -a; . /etc/kontur/kontur.env; set +a
exec runuser -u kontur -- env NODE_NO_WARNINGS=1 KONTUR_DATA="$KONTUR_DATA" node /opt/kontur/server/index.js "$@"
ADM
chmod 755 /usr/local/bin/kontur-admin
systemctl daemon-reload
systemctl enable --now kontur.service kontur-backup.timer >/dev/null
# брандмауэр: порт только для частных сетей (если ufw включён)
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16; do ufw allow from "$net" to any port "$port" proto tcp >/dev/null; done
fi
sleep 1
systemctl is-active --quiet kontur.service || { echo "Служба не запустилась: journalctl -u kontur -n 30"; exit 1; }
echo
echo "Готово. Сервер: $scheme://$ip:$port"
[ "$tls" = 1 ] && echo "Сертификат для устройств: /etc/kontur/tls/root-ca.pem (скопировать на телефон / компьютер и установить как доверенный — см. server/README.md)"
echo "Первый пользователь:  sudo kontur-admin user add <логин> --admin"
echo "Копия: ночью в ${backup:-/var/lib/kontur/backup} (проверка: sudo systemctl start kontur-backup && ls ${backup:-/var/lib/kontur/backup})"
