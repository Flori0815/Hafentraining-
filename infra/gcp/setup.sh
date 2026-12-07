#!/usr/bin/env bash
# Einmalige Einrichtung von Google Cloud für Hafentraining.
# In der Google Cloud Shell ausführen (https://shell.cloud.google.com):
#
#   PROJECT_ID=hafentraining-prod BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX bash infra/gcp/setup.sh
#
# Das Skript ist wiederholbar (legt nur an, was fehlt). Es
#  1. legt das Projekt an (falls nicht vorhanden) und verknüpft die Abrechnung,
#  2. aktiviert die nötigen APIs,
#  3. legt ein Docker-Repository (Artifact Registry) an,
#  4. legt zwei Dienstkonten an: „deploy“ (für GitHub Actions) und „run“ (für den laufenden Dienst),
#  5. richtet Workload Identity Federation ein: Nur Workflows aus GITHUB_REPO dürfen
#     als „deploy“ handeln – ohne gespeicherten Schlüssel,
#  6. gibt die Werte aus, die als GitHub-Repository-Variablen eingetragen werden.
#
# Später für Konten: Identity Platform / Firebase Auth und Firestore aktivieren
# (siehe docs/betrieb/google-cloud.md) – die Dienstkonten sind dafür vorbereitet.
set -euo pipefail

PROJECT_ID="${PROJECT_ID:?PROJECT_ID setzen, z. B. hafentraining-prod}"
REGION="${REGION:-europe-west3}"
GITHUB_REPO="${GITHUB_REPO:-Flori0815/Hafentraining-}"
BILLING_ACCOUNT="${BILLING_ACCOUNT:-}"
SERVICE="${SERVICE:-hafentraining}"
AR_REPO="${AR_REPO:-hafentraining}"
POOL="github"
PROVIDER="github-actions"

say() { printf '\n== %s\n' "$*"; }

say "Projekt $PROJECT_ID"
if ! gcloud projects describe "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud projects create "$PROJECT_ID" --name="Hafentraining"
fi
gcloud config set project "$PROJECT_ID" >/dev/null
if [[ -n "$BILLING_ACCOUNT" ]]; then
  gcloud billing projects link "$PROJECT_ID" --billing-account="$BILLING_ACCOUNT" >/dev/null
fi
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"

say "APIs aktivieren"
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  sts.googleapis.com \
  cloudresourcemanager.googleapis.com

say "Artifact Registry ($REGION/$AR_REPO)"
if ! gcloud artifacts repositories describe "$AR_REPO" --location="$REGION" >/dev/null 2>&1; then
  gcloud artifacts repositories create "$AR_REPO" --repository-format=docker --location="$REGION" \
    --description="Container der Hafentraining-App"
fi

say "Dienstkonten"
DEPLOY_SA="deploy@${PROJECT_ID}.iam.gserviceaccount.com"
RUN_SA="run@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$DEPLOY_SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create deploy --display-name="Deploy aus GitHub Actions"
gcloud iam service-accounts describe "$RUN_SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create run --display-name="Laufzeit des Dienstes (später: Konten, Datenbank)"

# deploy: Container hochladen, Cloud Run ausrollen, als „run“ ausführen lassen
for ROLE in roles/run.admin roles/artifactregistry.writer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$DEPLOY_SA" --role="$ROLE" --condition=None >/dev/null
done
gcloud iam service-accounts add-iam-policy-binding "$RUN_SA" \
  --member="serviceAccount:$DEPLOY_SA" --role=roles/iam.serviceAccountUser >/dev/null

say "Workload Identity Federation für $GITHUB_REPO"
if ! gcloud iam workload-identity-pools describe "$POOL" --location=global >/dev/null 2>&1; then
  gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"
fi
if ! gcloud iam workload-identity-pools providers describe "$PROVIDER" --location=global --workload-identity-pool="$POOL" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location=global --workload-identity-pool="$POOL" \
    --display-name="GitHub Actions ($GITHUB_REPO)" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition="assertion.repository == '${GITHUB_REPO}'"
fi
# nur dieses Repo darf als „deploy“ handeln
gcloud iam service-accounts add-iam-policy-binding "$DEPLOY_SA" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/attribute.repository/${GITHUB_REPO}" >/dev/null

WIF_PROVIDER="projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/providers/${PROVIDER}"

say "Fertig. In GitHub unter Settings → Secrets and variables → Actions → Variables eintragen:"
cat <<EOF
  GCP_PROJECT_ID   = ${PROJECT_ID}
  GCP_REGION       = ${REGION}
  GCP_WIF_PROVIDER = ${WIF_PROVIDER}
  GCP_DEPLOY_SA    = ${DEPLOY_SA}
  GCP_RUN_SA       = ${RUN_SA}
  GCP_SERVICE      = ${SERVICE}
  GCP_AR_REPO      = ${AR_REPO}
(Das sind keine Geheimnisse – Variablen genügen.)
EOF
