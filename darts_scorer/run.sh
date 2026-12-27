#!/usr/bin/with-contenv bashio
IP="$(bashio::config 'lan_ip')"
if [ ! -f /data/cert.pem ] || [ "$(cat /data/cert.ip 2>/dev/null)" != "$IP" ]; then
  bashio::log.info "Making a certificate for ${IP}"
  openssl req -x509 -newkey rsa:2048 -nodes -keyout /data/key.pem -out /data/cert.pem -days 825 \
    -subj "/CN=Darts scorer" -addext "subjectAltName=IP:${IP}" \
    -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=digitalSignature,keyEncipherment,keyCertSign" -addext "extendedKeyUsage=serverAuth"
  echo "$IP" > /data/cert.ip
fi
bashio::log.info "Open https://${IP}:8443 on your phones (or your Cloudflare address)"
export APP_VERSION="$(bashio::addon.version)" CERT_DIR=/data DATA_DIR=/data HTTPS_PORT=8443 HTTP_PORT=8099
if bashio::config.has_value 'pin'; then
  export DARTS_PIN="$(bashio::config 'pin')"
  bashio::log.info "Family PIN is on"
fi
exec node /app/server.js
