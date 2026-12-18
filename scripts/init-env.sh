#!/usr/bin/env bash
# Creates .env from .env.example and fills every empty secret with a random value.
# Usage (repository root):  ./scripts/init-env.sh
# Does nothing if .env already exists, so it never overwrites your passwords.
set -euo pipefail
cd "$(dirname "$0")/.." || exit 1
if [ -f .env ]; then echo ".env already exists: left unchanged."; exit 0; fi
command -v openssl >/dev/null || { echo "openssl is required"; exit 1; }

hex()  { openssl rand -hex 16; }          # 32 letters/digits: safe inside a database URL
b64()  { openssl rand -base64 48 | tr -d '\n'; }

awk -v pg="$(hex)" -v be="$(hex)" -v rp="$(hex)" -v jwt="$(b64)" '
  /^POSTGRES_PASSWORD=/        && $0 ~ /^POSTGRES_PASSWORD= / { sub(/^POSTGRES_PASSWORD=/, "POSTGRES_PASSWORD=" pg) }
  /^BACKEND_DB_PASSWORD=/      && $0 ~ /^BACKEND_DB_PASSWORD= / { sub(/^BACKEND_DB_PASSWORD=/, "BACKEND_DB_PASSWORD=" be) }
  /^REPORTING_DB_PASSWORD=/    && $0 ~ /^REPORTING_DB_PASSWORD= / { sub(/^REPORTING_DB_PASSWORD=/, "REPORTING_DB_PASSWORD=" rp) }
  /^JWT_SECRET=/               && $0 ~ /^JWT_SECRET= / { sub(/^JWT_SECRET=/, "JWT_SECRET=" jwt) }
  { print }
' .env.example > .env
chmod 600 .env
echo ".env created with random passwords (file mode 600). Start the stack: docker compose up --build"
