#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
  echo "Pemakaian: infra/deploy.sh <prod|staging> [--yes]"
  echo "  --yes   lewati konfirmasi interaktif (CI hijau dan snapshot sudah dicek manual)"
}

ENV_NAME="${1:-}"
shift || true
ASSUME_YES=false
AFTER_PULL=false
for argument in "$@"; do
  case "${argument}" in
    --yes) ASSUME_YES=true ;;
    --after-pull) AFTER_PULL=true ;;
    *) usage; exit 2 ;;
  esac
done

case "${ENV_NAME}" in
  prod) ENV_LABEL=production ;;
  staging) ENV_LABEL=staging ;;
  *) usage; exit 2 ;;
esac

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG_DIR="${PRELOVED_CONFIG_DIR:-/srv/preloved/config}"
ENV_FILE="${CONFIG_DIR}/.env.${ENV_LABEL}"
EDGE_ENV_FILE="${CONFIG_DIR}/.env.edge"
SEAWEED_S3_CONFIG="${CONFIG_DIR}/s3.${ENV_NAME}.json"
STATE_FILE="${REPO_DIR}/infra/.deployed-${ENV_NAME}"
HISTORY_FILE="${REPO_DIR}/infra/.deployed-${ENV_NAME}.log"
BRANCH="${PRELOVED_BRANCH:-main}"
READY_TIMEOUT_SECONDS="${READY_TIMEOUT_SECONDS:-240}"
APP_COMPOSE="${REPO_DIR}/infra/compose/app.yml"
EDGE_COMPOSE="${REPO_DIR}/infra/compose/edge.yml"

log() { printf '[deploy %s %s] %s\n' "${ENV_NAME}" "$(TZ=Asia/Jakarta date '+%Y-%m-%dT%H:%M:%S%z')" "$*"; }
fail() { log "GAGAL: $*"; exit 1; }

confirm() {
  local question="$1"
  if [ "${ASSUME_YES}" = true ]; then
    log "${question} -> ya (--yes)"
    return 0
  fi
  local answer
  read -r -p "${question} [y/N] " answer
  [ "${answer}" = "y" ] || [ "${answer}" = "Y" ]
}

require_file() {
  local file="$1"
  [ -f "${file}" ] || fail "file ${file} tidak ada"
  local mode
  mode="$(stat -c '%a' "${file}")"
  if [ "${mode}" != "600" ] && [ "${mode}" != "400" ]; then
    fail "permission ${file} adalah ${mode}; jalankan chmod 600 ${file}"
  fi
}

env_value() {
  local key="$1"
  grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 | cut -d= -f2-
}

render_seaweed_config() {
  local access_key secret_key template rendered
  access_key="$(env_value S3_ACCESS_KEY_ID)"
  secret_key="$(env_value S3_SECRET_ACCESS_KEY)"
  [[ "${access_key}" =~ ^[A-Za-z0-9_-]{16,}$ ]] || fail "S3_ACCESS_KEY_ID harus 16+ karakter [A-Za-z0-9_-]"
  [[ "${secret_key}" =~ ^[A-Za-z0-9_-]{32,}$ ]] || fail "S3_SECRET_ACCESS_KEY harus 32+ karakter [A-Za-z0-9_-]"
  template="$(<"${REPO_DIR}/infra/seaweedfs/s3.template.json")"
  rendered="${template//__S3_ACCESS_KEY_ID__/${access_key}}"
  rendered="${rendered//__S3_SECRET_ACCESS_KEY__/${secret_key}}"
  if [ -f "${SEAWEED_S3_CONFIG}" ] && [ "$(<"${SEAWEED_S3_CONFIG}")" = "${rendered}" ]; then
    return 0
  fi
  (umask 077 && printf '%s\n' "${rendered}" > "${SEAWEED_S3_CONFIG}")
  log "config S3 SeaweedFS ditulis ke ${SEAWEED_S3_CONFIG}"
}

app_compose() {
  local profiles=()
  if [ "${ENV_NAME}" = prod ]; then profiles+=(--profile analytics); fi
  DEPLOY_ENV="${ENV_NAME}" ENV_FILE="${ENV_FILE}" SEAWEED_S3_CONFIG="${SEAWEED_S3_CONFIG}" IMAGE_TAG="${IMAGE_TAG}" \
    docker compose -p "${ENV_NAME}" --env-file "${ENV_FILE}" -f "${APP_COMPOSE}" "${profiles[@]}" "$@"
}

edge_compose() {
  EDGE_ENV_FILE="${EDGE_ENV_FILE}" docker compose -f "${EDGE_COMPOSE}" "$@"
}

ensure_networks() {
  local network
  for network in preloved-prod-edge preloved-staging-edge; do
    docker network inspect "${network}" >/dev/null 2>&1 || docker network create "${network}" >/dev/null
  done
}

ensure_edge() {
  require_file "${EDGE_ENV_FILE}"
  edge_compose up -d
  local attempt
  for attempt in 1 2 3 4 5 6 7 8 9 10; do
    if edge_compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
      return 0
    fi
    log "menunggu Caddy siap (percobaan ${attempt})"
    sleep 3
  done
  fail "Caddy tidak bisa reload; cek Caddyfile dan log: docker compose -f infra/compose/edge.yml logs caddy"
}

service_health() {
  local container
  container="$(app_compose ps -q "$1")"
  [ -n "${container}" ] || { echo missing; return 0; }
  docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "${container}"
}

wait_ready() {
  local deadline=$((SECONDS + READY_TIMEOUT_SECONDS))
  local api_status web_status
  while [ "${SECONDS}" -lt "${deadline}" ]; do
    api_status="$(service_health api)"
    web_status="$(service_health web)"
    if [ "${api_status}" = healthy ] && [ "${web_status}" = healthy ]; then
      app_compose exec -T api bun -e \
        "fetch('http://127.0.0.1:3001/api/v1/ready').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" \
        && return 0
    fi
    if [ "${api_status}" = unhealthy ] || [ "${web_status}" = unhealthy ]; then
      log "status: api=${api_status} web=${web_status}"
    fi
    sleep 5
  done
  log "timeout: api=${api_status:-?} web=${web_status:-?}"
  return 1
}

rollback() {
  local previous_tag="$1"
  if [ -z "${previous_tag}" ]; then
    log "tidak ada tag sebelumnya; rollback tidak bisa dilakukan"
    return 1
  fi
  if ! docker image inspect "preloved-api:${previous_tag}" >/dev/null 2>&1 \
    || ! docker image inspect "preloved-web-${ENV_NAME}:${previous_tag}" >/dev/null 2>&1; then
    log "image tag ${previous_tag} tidak ada di host; rollback tidak bisa dilakukan"
    return 1
  fi
  log "rollback ke tag ${previous_tag}"
  IMAGE_TAG="${previous_tag}"
  app_compose up -d --no-build api web
  wait_ready
}

main() {
  command -v docker >/dev/null || fail "docker tidak ditemukan"
  require_file "${ENV_FILE}"
  cd "${REPO_DIR}"

  exec 9>"/tmp/preloved-deploy-${ENV_NAME}.lock"
  flock -n 9 || fail "deploy ${ENV_NAME} lain sedang berjalan"

  local previous_tag=""
  [ -f "${STATE_FILE}" ] && previous_tag="$(<"${STATE_FILE}")"

  if [ "${AFTER_PULL}" = false ]; then
    [ -z "$(git status --porcelain --untracked-files=no)" ] || fail "working tree repo tidak bersih"
    git fetch --quiet origin "${BRANCH}"
    local target_sha
    target_sha="$(git rev-parse "origin/${BRANCH}")"
    log "commit target: ${target_sha}"

    local ci_status=""
    if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
      ci_status="$(gh run list --commit "${target_sha}" --workflow CI --limit 1 --json conclusion -q '.[0].conclusion' 2>/dev/null || true)"
    fi
    if [ "${ci_status}" = success ]; then
      log "CI untuk commit target: success"
    else
      log "status CI commit target: ${ci_status:-tidak diketahui}"
      confirm "Apakah CI untuk ${target_sha:0:12} sudah lulus (cek GitHub Actions)?" || fail "deploy dibatalkan: CI belum terkonfirmasi"
    fi

    local migration_base="${previous_tag:-HEAD}"
    git cat-file -e "${migration_base}^{commit}" 2>/dev/null || migration_base=HEAD
    if [ -n "$(git diff --name-only "${migration_base}" "${target_sha}" -- apps/api/drizzle)" ]; then
      log "rilis ini berisi migration baru:"
      git diff --name-only "${migration_base}" "${target_sha}" -- apps/api/drizzle
      confirm "Snapshot VPS sudah dibuat di panel provider?" || fail "deploy dibatalkan: buat snapshot dulu"
    fi

    git merge --ff-only --quiet "origin/${BRANCH}" || fail "git pull gagal (bukan fast-forward)"
    local forwarded_args=(--after-pull)
    [ "${ASSUME_YES}" = true ] && forwarded_args+=(--yes)
    exec 9>&-
    exec "${REPO_DIR}/infra/deploy.sh" "${ENV_NAME}" "${forwarded_args[@]}"
  fi

  IMAGE_TAG="$(git rev-parse --short=12 HEAD)"
  log "tag baru: ${IMAGE_TAG}; tag aktif: ${previous_tag:-belum ada}"

  render_seaweed_config
  ensure_networks
  ensure_edge

  log "build image"
  app_compose build api web

  log "jalankan postgres dan seaweedfs"
  app_compose up -d postgres seaweedfs
  local deadline=$((SECONDS + 120))
  until [ "$(service_health postgres)" = healthy ] && [ "$(service_health seaweedfs)" = healthy ]; do
    [ "${SECONDS}" -lt "${deadline}" ] || fail "postgres atau seaweedfs tidak sehat"
    sleep 3
  done

  log "jalankan migration dengan user migrator"
  app_compose --profile tools run --rm --no-deps migrate || fail "migration gagal; versi aktif tidak berubah"

  log "jalankan container dengan tag ${IMAGE_TAG}"
  app_compose up -d --no-build --remove-orphans
  app_compose --profile tools run --rm storage-health || log "peringatan: health.txt CDN gagal ditulis"

  if wait_ready; then
    printf '%s\n' "${IMAGE_TAG}" > "${STATE_FILE}"
    printf '%s %s ok\n' "$(TZ=Asia/Jakarta date '+%Y-%m-%dT%H:%M:%S%z')" "${IMAGE_TAG}" >> "${HISTORY_FILE}"
    log "deploy selesai: ${IMAGE_TAG}"
    return 0
  fi

  printf '%s %s failed\n' "$(TZ=Asia/Jakarta date '+%Y-%m-%dT%H:%M:%S%z')" "${IMAGE_TAG}" >> "${HISTORY_FILE}"
  log "/ready tidak sehat dalam ${READY_TIMEOUT_SECONDS} detik"
  app_compose logs --tail 80 api web || true
  if rollback "${previous_tag}"; then
    printf '%s %s rollback\n' "$(TZ=Asia/Jakarta date '+%Y-%m-%dT%H:%M:%S%z')" "${previous_tag}" >> "${HISTORY_FILE}"
    fail "deploy ${IMAGE_TAG} gagal; versi ${previous_tag} aktif kembali"
  fi
  fail "deploy ${IMAGE_TAG} gagal dan rollback tidak berhasil; ikuti docs/runbook.md"
}

main
