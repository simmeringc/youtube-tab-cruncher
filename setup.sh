#!/bin/bash
# Generates manifest.json from manifest.template.json and the OAuth client ID in .env.
set -euo pipefail
cd "$(dirname "$0")"

EXAMPLE_ID="your_client_id_here.apps.googleusercontent.com"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example."
fi

# shellcheck disable=SC1091
source .env

if [ -z "${OAUTH_CLIENT_ID:-}" ]; then
  echo "Error: OAUTH_CLIENT_ID is not set in .env"
  exit 1
fi

sed "s|__OAUTH_CLIENT_ID__|${OAUTH_CLIENT_ID}|" manifest.template.json > manifest.json
echo "Generated manifest.json."

if [ "$OAUTH_CLIENT_ID" = "$EXAMPLE_ID" ]; then
  echo "Note: .env still has the example client ID. The extension will load, but"
  echo "Sign in with Google will fail until you put your real client ID in .env"
  echo "and run ./setup.sh again."
fi
