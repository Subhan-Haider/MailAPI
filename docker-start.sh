#!/bin/sh
set -eu

if ! awk '$5 == "/app/data" { mounted = 1 } END { exit !mounted }' /proc/self/mountinfo; then
  echo "Mailhub requires a persistent volume mounted at /app/data." >&2
  exit 1
fi

DATABASE_URL=${DATABASE_URL:-file:/app/data/Mailhub.db}
database_file=${DATABASE_URL#file:/app/data/}
if [ "$database_file" = "$DATABASE_URL" ]; then
  echo "DATABASE_URL must start with file:/app/data/." >&2
  exit 1
fi
case "$database_file" in
  ""|.|..|*/*|*\?*|*\%*|*\#*)
    echo "DATABASE_URL must point to a SQLite file directly inside /app/data." >&2
    exit 1
    ;;
esac
export DATABASE_URL
node scripts/database.mjs deploy
exec node server.js
