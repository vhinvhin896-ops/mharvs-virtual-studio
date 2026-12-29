#!/bin/bash
# Regenerates the local HTTPS CA + leaf cert (keys are gitignored).
# Run from anywhere; certs land in <project>/certs. Restart both servers after.
set -e
cd "$(dirname "$0")/.."
mkdir -p certs
LAN_IP=$(ipconfig getifaddr en0 || echo 127.0.0.1)
openssl req -x509 -newkey rsa:2048 -nodes -keyout certs/ca.key -out certs/ca.pem \
  -days 3650 -subj "/CN=Mharvs Virtual Studio Local CA"
openssl req -newkey rsa:2048 -nodes -keyout certs/server.key -out certs/server.csr \
  -subj "/CN=mharvinvirtualstudio.com"
printf 'subjectAltName=DNS:localhost,DNS:mharvinvirtualstudio.com,DNS:*.local,IP:127.0.0.1,IP:0.0.0.0,IP:%s,IP:::1\n' "$LAN_IP" > certs/san.ext
openssl x509 -req -in certs/server.csr -CA certs/ca.pem -CAkey certs/ca.key \
  -CAcreateserial -out certs/server.pem -days 825 -extfile certs/san.ext
rm -f certs/server.csr
echo "Certs regenerated for LAN IP $LAN_IP."
echo "Trust the CA (this Mac): security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db certs/ca.pem"
echo "Then restart: frontend npm run dev; backend uvicorn with --ssl-keyfile/--ssl-certfile."
