#!/usr/bin/env bash
# Deploys the API server to Cloud Run as service 'fishbowl-api'.
#
# Usage: GCP_PROJECT=my-project SWEEP_TOKEN=<secret> ./scripts/deploy-server.sh
#    or: SWEEP_TOKEN=<secret> ./scripts/deploy-server.sh my-project
#
# SWEEP_TOKEN protects POST /api/presence/sweep; after deploying, create a
# Cloud Scheduler job that calls it every minute (see README "Deploying").
#
# Never run by CI/automation — deploys are manual and explicit.
set -euo pipefail

PROJECT="${1:-${GCP_PROJECT:-}}"
REGION="${REGION:-us-central1}"

if [[ -z "$PROJECT" ]]; then
  echo "✗ No project id given. Pass it as the first argument or set GCP_PROJECT." >&2
  echo "  Example: GCP_PROJECT=my-fishbowl SWEEP_TOKEN=... ./scripts/deploy-server.sh" >&2
  exit 1
fi

if [[ "$PROJECT" == demo-* ]]; then
  echo "✗ '$PROJECT' is an emulator-only demo project id; refusing to deploy to it." >&2
  exit 1
fi

if [[ -z "${SWEEP_TOKEN:-}" ]]; then
  echo "✗ SWEEP_TOKEN is not set. Generate one (e.g. 'openssl rand -hex 32') and export it." >&2
  exit 1
fi

cd "$(dirname "$0")/.."

echo "Deploying fishbowl-api to Cloud Run in '$PROJECT' ($REGION)..."
gcloud run deploy fishbowl-api \
  --source server \
  --project "$PROJECT" \
  --region "$REGION" \
  --allow-unauthenticated \
  --set-env-vars "SWEEP_TOKEN=${SWEEP_TOKEN}"

echo
echo "Done. If you haven't yet, create the presence-sweep Cloud Scheduler job:"
echo "  see README.md → Deploying → 'Schedule the presence sweep'."
