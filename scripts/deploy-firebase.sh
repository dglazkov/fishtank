#!/usr/bin/env bash
# Deploys Firestore security rules and indexes to a real Firebase project.
#
# Usage: FIREBASE_PROJECT=my-project ./scripts/deploy-firebase.sh
#    or: ./scripts/deploy-firebase.sh my-project
#
# Never run by CI/automation — deploys are manual and explicit.
set -euo pipefail

PROJECT="${1:-${FIREBASE_PROJECT:-}}"

if [[ -z "$PROJECT" ]]; then
  echo "✗ No project id given. Pass it as the first argument or set FIREBASE_PROJECT." >&2
  echo "  Example: FIREBASE_PROJECT=my-fishbowl ./scripts/deploy-firebase.sh" >&2
  exit 1
fi

if [[ "$PROJECT" == demo-* ]]; then
  echo "✗ '$PROJECT' is an emulator-only demo project id; refusing to deploy to it." >&2
  exit 1
fi

cd "$(dirname "$0")/.."

echo "Deploying Firestore rules + indexes to project '$PROJECT'..."
npx firebase deploy --only firestore:rules,firestore:indexes --project "$PROJECT"
