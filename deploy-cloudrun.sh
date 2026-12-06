#!/usr/bin/env bash
# One-command Google Cloud Run deployment for AapdaSetu.
# Usage:
#   export GCP_PROJECT_ID="your-gcp-project"
#   export GEMINI_API_KEY="your-gemini-key"   # optional but recommended; stored in Secret Manager only
#   ./deploy-cloudrun.sh
set -euo pipefail

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${GCP_REGION:-asia-south1}"
SERVICE="${CLOUD_RUN_SERVICE:-aapdasetu}"
SECRET_NAME="${GEMINI_SECRET_NAME:-aapdasetu-gemini-key}"

if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" ]]; then
  echo "ERROR: Set GCP_PROJECT_ID or run 'gcloud config set project <id>'." >&2
  exit 1
fi

echo "==> Project: ${PROJECT_ID} | Region: ${REGION} | Service: ${SERVICE}"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  --project "${PROJECT_ID}"

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
COMPUTE_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
CB_SA="${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com"

DEPLOY_ARGS=(
  run deploy "${SERVICE}"
  --source .
  --project "${PROJECT_ID}"
  --region "${REGION}"
  --platform managed
  --allow-unauthenticated
  --memory 1Gi
  --cpu 1
  --timeout 120
  --concurrency 40
  --min-instances 0
  --max-instances 3
  --set-env-vars "GEMINI_MODEL=gemini-2.5-flash,DATA_DIR=/tmp/aapdasetu"
)

if [[ -n "${GEMINI_API_KEY:-}" ]]; then
  echo "==> Storing Gemini key in Secret Manager (${SECRET_NAME}) — never in repo or image..."
  if ! gcloud secrets describe "${SECRET_NAME}" --project "${PROJECT_ID}" >/dev/null 2>&1; then
    gcloud secrets create "${SECRET_NAME}" --replication-policy="automatic" --project "${PROJECT_ID}"
  fi
  printf '%s' "${GEMINI_API_KEY}" | gcloud secrets versions add "${SECRET_NAME}" --data-file=- --project "${PROJECT_ID}"

  for sa in "${COMPUTE_SA}" "${CB_SA}"; do
    gcloud secrets add-iam-policy-binding "${SECRET_NAME}" \
      --project "${PROJECT_ID}" \
      --member="serviceAccount:${sa}" \
      --role="roles/secretmanager.secretAccessor" >/dev/null
  done
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${CB_SA}" \
    --role="roles/run.admin" >/dev/null

  DEPLOY_ARGS+=(--set-secrets "GEMINI_API_KEY=${SECRET_NAME}:latest")
else
  echo "WARNING: GEMINI_API_KEY not exported — deploying in graceful local-fallback mode."
  echo "         Add the secret later and run again to enable live Gemini extraction."
fi

echo "==> Deploying to Cloud Run..."
gcloud "${DEPLOY_ARGS[@]}"

URL="$(gcloud run services describe "${SERVICE}" --project "${PROJECT_ID}" --region "${REGION}" --format='value(status.url)')"
echo ""
echo "✅ Live Cloud Run URL: ${URL}"
echo "   Health check: ${URL}/api/health"
