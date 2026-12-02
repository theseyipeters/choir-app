#!/bin/bash
# Double-click this file to start GPC Opic Choir. Close this window to stop it.
cd "$(dirname "$0")"
if ! nc -z 127.0.0.1 27017 2>/dev/null; then
  echo "Starting MongoDB..."
  brew services start mongodb-community >/dev/null 2>&1 || true
  sleep 2
fi
if [ ! -x .venv/bin/python ]; then
  echo "First run: setting up (this takes a few seconds)..."
  python3 -m venv .venv && .venv/bin/pip install -q pymongo || { echo "Setup failed."; read -r; exit 1; }
fi
.venv/bin/python app.py
