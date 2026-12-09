#!/usr/bin/env bash
set -Eeuo pipefail

ENV_NAME="${1:-}"
case "${ENV_NAME}" in
  prod) ENV_LABEL=production ;;
  staging) ENV_LABEL=staging ;;
  edge) ENV_LABEL=edge ;;
  *)
    echo "Pemakaian: infra/compose.sh <prod|staging|edge> <perintah docker compose...>"
    echo "Contoh:    infra/compose.sh prod ps"
    echo "           infra/compose.sh prod logs -f --tail 100 api"
    echo "           infra/compose.sh prod run --rm api bun src/cli/admin-create.ts --email admin@example.com"
    exit 2
    ;;
esac
shift

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG_DIR="${PRELOVED_CONFIG_DIR:-/srv/preloved/config}"

if [ "${ENV_NAME}" = edge ]; then
  EDGE_ENV_FILE="${CONFIG_DIR}/.env.edge" exec docker compose -f "${REPO_DIR}/infra/compose/edge.yml" "$@"
fi

STATE_FILE="${REPO_DIR}/infra/.deployed-${ENV_NAME}"
if [ -z "${IMAGE_TAG:-}" ]; then
  [ -f "${STATE_FILE}" ] || { echo "Belum ada deploy untuk ${ENV_NAME}. Set IMAGE_TAG secara manual."; exit 1; }
  IMAGE_TAG="$(<"${STATE_FILE}")"
fi

profiles=(--profile tools)
if [ "${ENV_NAME}" = prod ]; then profiles+=(--profile analytics); fi

DEPLOY_ENV="${ENV_NAME}" \
  ENV_FILE="${CONFIG_DIR}/.env.${ENV_LABEL}" \
  SEAWEED_S3_CONFIG="${CONFIG_DIR}/s3.${ENV_NAME}.json" \
  IMAGE_TAG="${IMAGE_TAG}" \
  exec docker compose -p "${ENV_NAME}" --env-file "${CONFIG_DIR}/.env.${ENV_LABEL}" \
  -f "${REPO_DIR}/infra/compose/app.yml" "${profiles[@]}" "$@"
