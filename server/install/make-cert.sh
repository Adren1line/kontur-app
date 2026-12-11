#!/bin/sh
# Собственный корневой сертификат и сертификат сервера Контура для HTTPS внутри домашней сети.
# usage: make-cert.sh <папка> <адрес-ВМ> [имя-хоста] [группа-службы]   например: make-cert.sh /etc/kontur/tls 192.168.1.50 kontur.local kontur
# Создаёт: root-ca.pem (его ставят на телефоны и компьютеры ОДИН раз), server.pem + server.key (для сервера).
# Корневой сертификат ограничен (nameConstraints): он годится только для адреса ВМ, имени хоста и localhost — даже украденный ключ не позволит выдать сертификат для чужого сайта.
# root-ca.key (600, только root) НИКУДА не копировать и на устройства не ставить: на устройства идёт только root-ca.pem. Ключ сервера server.key — root:<группа службы> 640, чтобы служба его прочла.
# Корневой ключ остаётся только в этой папке; сертификат сервера действует 825 дней (предел для iOS) — потом запустить снова.
set -eu
dir=${1:?папка}; ip=${2:?адрес ВМ, например 192.168.1.50}; host=${3:-kontur.local}; grp=${4:-}
mkdir -p "$dir"; cd "$dir"; umask 077
if [ -f root-ca.key ] && [ "$(cat ca-ip 2>/dev/null)" != "$ip" ]; then
  echo "Адрес ВМ изменился ($(cat ca-ip 2>/dev/null) -> $ip): корневой сертификат ограничен прежним адресом. Удалите root-ca.* в $dir, запустите снова и поставьте новый root-ca.pem на устройства." >&2; exit 1
fi
if [ ! -f root-ca.key ]; then
  openssl genrsa -out root-ca.key 3072 2>/dev/null
  openssl req -x509 -new -key root-ca.key -sha256 -days 3650 -out root-ca.pem \
    -subj "/CN=Kontur local CA" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -addext "nameConstraints=critical,permitted;IP:$ip/255.255.255.255,permitted;DNS:$host,permitted;DNS:localhost"
  echo "$ip" > ca-ip
fi
openssl genrsa -out server.key 2048 2>/dev/null
openssl req -new -key server.key -out server.csr -subj "/CN=$host"
printf 'basicConstraints=CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:%s,DNS:%s,DNS:localhost\n' "$ip" "$host" > server.ext
openssl x509 -req -in server.csr -CA root-ca.pem -CAkey root-ca.key -CAcreateserial -out server.pem -days 825 -sha256 -extfile server.ext 2>/dev/null
rm -f server.csr server.ext
chmod 644 root-ca.pem server.pem; chmod 600 root-ca.key
if [ -n "$grp" ]; then chgrp "$grp" server.key; chmod 640 server.key; else chmod 600 server.key; fi
echo "Готово: $dir/root-ca.pem (поставить на устройства), $dir/server.pem, $dir/server.key"
