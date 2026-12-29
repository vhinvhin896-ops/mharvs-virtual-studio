#!/bin/bash
# Maps mharvinvirtualstudio.com to this Mac so the studio opens at
# http://mharvinvirtualstudio.com:5173 instead of localhost.
# Requires your sudo password (system file change).
set -e
NAME="mharvinvirtualstudio.com"
if grep -q "$NAME" /etc/hosts; then
  echo "May hosts entry na:"
  grep "$NAME" /etc/hosts
else
  echo "127.0.0.1 $NAME" | sudo tee -a /etc/hosts >/dev/null
  echo "Idinagdag: 127.0.0.1 $NAME"
fi
LAN_IP=$(ipconfig getifaddr en0 || true)
echo ""
echo "Buksan sa Mac na ito:  http://$NAME:5173"
echo "Sa ibang devices sa WiFi: http://${LAN_IP:-<LAN-IP>}:5173"
echo "O kung gusto mong gumana ang $NAME sa ibang devices, idagdag sa hosts ng bawat device:"
echo "  ${LAN_IP:-<LAN-IP>} $NAME"
echo ""
echo "Tandaan: http lang (walang HTTPS certificate ang local dev server)."
