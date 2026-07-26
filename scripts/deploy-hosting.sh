#!/usr/bin/env bash
# Builds the web app with production Firebase config and deploys it to
# Firebase Hosting. The /api/** → fishbowl-api rewrite lives in firebase.json,
# so deploy the Cloud Run service first (deploy-server.sh).
#
# Usage:
#   FIREBASE_PROJECT=my-project \
#   VITE_FIREBASE_API_KEY=... VITE_FIREBASE_AUTH_DOMAIN=... \
#   VITE_FIREBASE_PROJECT_ID=... VITE_FIREBASE_STORAGE_BUCKET=... \
#   VITE_FIREBASE_MESSAGING_SENDER_ID=... VITE_FIREBASE_APP_ID=... \
#   ./scripts/deploy-hosting.sh
#
# Never run by CI/automation — deploys are manual and explicit.
set -euo pipefail

PROJECT="${1:-${FIREBASE_PROJECT:-}}"

if [[ -z "$PROJECT" ]]; then
  echo "✗ No project id given. Pass it as the first argument or set FIREBASE_PROJECT." >&2
  echo "  Example: FIREBASE_PROJECT=my-fishbowl ./scripts/deploy-hosting.sh" >&2
  exit 1
fi

if [[ "$PROJECT" == demo-* ]]; then
  echo "✗ '$PROJECT' is an emulator-only demo project id; refusing to deploy to it." >&2
  exit 1
fi

REQUIRED_VARS=(
  VITE_FIREBASE_API_KEY
  VITE_FIREBASE_AUTH_DOMAIN
  VITE_FIREBASE_PROJECT_ID
  VITE_FIREBASE_STORAGE_BUCKET
  VITE_FIREBASE_MESSAGING_SENDER_ID
  VITE_FIREBASE_APP_ID
)
MISSING=0
for var in "${REQUIRED_VARS[@]}"; do
  if [[ -z "${!var:-}" ]]; then
    echo "✗ $var is not set (find it in the Firebase console → Project settings → Your apps)." >&2
    MISSING=1
  fi
done
if [[ "$MISSING" -ne 0 ]]; then
  exit 1
fi

cd "$(dirname "$0")/.."

echo "Building web app for production..."
npm run build -w web

echo "Deploying hosting to project '$PROJECT'..."
npx firebase deploy --only hosting --project "$PROJECT"
