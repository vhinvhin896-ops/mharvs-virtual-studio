#!/bin/bash
# Copies the local CA cert to your Desktop so you can AirDrop/share it to other
# devices on the WiFi. Installing it there makes https://<LAN-IP>:5173 and
# https://mharvinvirtualstudio.com:5173 trusted (no browser warning).
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)/certs/ca.pem"
DEST="$HOME/Desktop/mharvs-virtual-studio-ca.pem"
cp "$SRC" "$DEST"
echo "CA copied to: $DEST"
echo ""
echo "Paano i-trust sa ibang devices:"
echo "  macOS:   double-click ang .pem -> Keychain Access -> markahan ang cert -> Get Info -> Trust -> Always Trust"
echo "           o: security add-trusted-cert -r trustRoot -k ~/Library/Keychains/login.keychain-db mharvs-virtual-studio-ca.pem"
echo "  iOS:     AirDrop ang .pem -> Settings -> Profile Downloaded -> Install; then Settings -> General -> About ->"
echo "           Certificate Trust Settings -> i-enable ang full trust para sa Mharvs Virtual Studio Local CA"
echo "  Windows: double-click -> Install Certificate -> Local Machine -> Place all certificates in: Trusted Root Certification Authorities"
echo "  Android: Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate"
echo ""
echo "Sa Mac na ito, trusted na ang CA (login keychain). Walang warning ang https://localhost:5173."
