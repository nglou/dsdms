#!/bin/sh
# Generates a self-signed certificate on first start unless one is mounted at /etc/nginx/certs.
set -e
CERT_DIR=/etc/nginx/certs
mkdir -p "$CERT_DIR"
if [ -f "$CERT_DIR/tls.crt" ] && [ -f "$CERT_DIR/tls.key" ]; then
  echo "entrypoint-certs: using existing certificate in $CERT_DIR"
elif [ -e "$CERT_DIR/tls.crt" ] || [ -e "$CERT_DIR/tls.key" ]; then
  # Never overwrite half of the operator's own pair.
  echo "entrypoint-certs: only one of tls.crt and tls.key exists in $CERT_DIR; provide both, or remove both to generate a self-signed pair" >&2
  exit 1
else
  echo "entrypoint-certs: generating self-signed certificate"
  openssl req -x509 -nodes -newkey rsa:2048 -days 825 -subj "/CN=dsdms" \
    -keyout "$CERT_DIR/tls.key" -out "$CERT_DIR/tls.crt"
fi
