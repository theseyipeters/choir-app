#!/bin/bash
# Double-click this file to start GPC Opic Choir. Close this window to stop it.
cd "$(dirname "$0")"

# Use Node 22 from nvm if available (Node >= 20.19 is required).
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm use >/dev/null 2>&1

if ! nc -z 127.0.0.1 27017 2>/dev/null; then
  echo "Starting MongoDB..."
  brew services start mongodb-community >/dev/null 2>&1 || true
  sleep 2
fi
if [ ! -d node_modules ]; then
  echo "First run: installing (this takes a minute)..."
  npm install --no-audit --no-fund || { echo "Install failed."; read -r; exit 1; }
fi
if [ ! -f .next/BUILD_ID ] || [ -n "$(find app components lib -newer .next/BUILD_ID -type f 2>/dev/null | head -1)" ]; then
  echo "Building the app..."
  npm run build || { echo "Build failed."; read -r; exit 1; }
fi
(sleep 2 && open "http://127.0.0.1:8765") &
echo "GPC Opic Choir is running at http://127.0.0.1:8765 — close this window to stop."
npm start
