#!/usr/bin/env bash
# 먹보기를 k3s(traefik)에 올린다. HTTPS 는 앞단의 Nginx Proxy Manager 가 맡는다.
#
#   cp meokbogi.env.example meokbogi.env   # 비밀값 채우기
#   (01-config.yaml, 40-ingress.yaml 의 meokbogi.example.com 을 내 도메인으로)
#   ./deploy.sh                            # 또는 ./deploy.sh 다른.env
#
# meokbogi.env 의 DATABASE_URL 이 local 이면 PostgreSQL 을 같이 올리고, postgres://… 이면 그 DB에 붙는다.
#
# 환경변수 (모두 선택):
#   MEOKBOGI_TAG=2.6.0   두 이미지의 태그 (기본 latest)
#   API_TAG / WEB_TAG    이미지마다 태그. Wharfline 이 tag@sha256:… 로 넘긴다. MEOKBOGI_TAG 보다 우선
#   KUBECTL="kubectl --context prod"
set -euo pipefail

cd "$(dirname "$0")"
ENV_FILE="${1:-meokbogi.env}"
NS=meokbogi
KUBECTL="${KUBECTL:-kubectl}"

die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
info() { printf '\033[36m▸ %s\033[0m\n' "$*"; }
warn() { printf '\033[33m! %s\033[0m\n' "$*"; }

[ -f "$ENV_FILE" ] || die "$ENV_FILE 이 없습니다. cp meokbogi.env.example $ENV_FILE 후 값을 채워주세요."

# ---- env 파일 읽기 ------------------------------------------------------------
# KEY=VALUE 를 값 그대로 쓴 파일(kubectl 방식)과, 특수문자가 있는 값을 따옴표로 감싼 파일(docker compose 방식,
# Wharfline 이 쓰는 .env)을 모두 받는다. 감싼 따옴표를 벗겨 값 그대로인 임시 파일을 만들어 그것만 쓴다.
SECRET_ENV="$(mktemp)"
trap 'rm -f "$SECRET_ENV"' EXIT
chmod 600 "$SECRET_ENV"
awk '
    /^[[:space:]]*(#|$)/ { next }
    {
        sub(/^export[[:space:]]+/, "")
        i = index($0, "="); if (!i) next
        key = substr($0, 1, i - 1); value = substr($0, i + 1)
        if (value ~ /^'\''.*'\''$/) {
            value = substr(value, 2, length(value) - 2)
        } else if (value ~ /^".*"$/) {
            # compose 방식의 큰따옴표: \\ \" \$ 를 푼다
            raw = substr(value, 2, length(value) - 2); value = ""
            for (j = 1; j <= length(raw); j++) {
                c = substr(raw, j, 1)
                if (c == "\\" && j < length(raw)) { j++; c = substr(raw, j, 1) }
                value = value c
            }
        }
        print key "=" value
    }
' "$ENV_FILE" > "$SECRET_ENV"

env_value() { sed -n "s/^$1=//p" "$SECRET_ENV" | tail -n 1; }

DATABASE_URL="$(env_value DATABASE_URL)"
for key in DJANGO_SECRET_KEY PUSH_API_TOKEN; do
    value="$(env_value "$key")"
    [ -n "$value" ] && [ "$value" != "change-me" ] || die "$ENV_FILE 의 $key 를 채워주세요."
done

case "$DATABASE_URL" in
    ""|local|LOCAL)
        DB_MODE=local
        for key in DB_NAME DB_USER DB_PASSWORD; do
            value="$(env_value "$key")"
            [ -n "$value" ] && [ "$value" != "change-me" ] || die "DATABASE_URL=local 이면 $ENV_FILE 의 $key 가 필요합니다."
        done
        ;;
    postgres://*|postgresql://*)
        DB_MODE=external ;;
    *)
        die "DATABASE_URL 은 local 또는 postgres://user:password@host:5432/db 형식이어야 합니다." ;;
esac

# ---- 템플릿 값 ------------------------------------------------------------------
API_TAG="${API_TAG:-${MEOKBOGI_TAG:-latest}}"
WEB_TAG="${WEB_TAG:-${MEOKBOGI_TAG:-latest}}"
# ${API_TAG} ${WEB_TAG} 만 바꾼다. (envsubst 처럼 전부 바꾸면 yaml 안의 셸 스크립트 $i 등이 지워진다)
render() {
    sed -e "s|\${API_TAG}|${API_TAG}|g" -e "s|\${WEB_TAG}|${WEB_TAG}|g" "$@"
}

if grep -q "meokbogi.example.com" 01-config.yaml 40-ingress.yaml; then
    warn "01-config.yaml / 40-ingress.yaml 에 아직 meokbogi.example.com 이 있습니다. 내 도메인으로 바꿨는지 확인하세요."
fi

# ---- 올리기 -------------------------------------------------------------------
info "네임스페이스"
$KUBECTL apply -f 00-namespace.yaml

info "설정·비밀값 ($ENV_FILE → secret/meokbogi-secret)"
$KUBECTL -n "$NS" create secret generic meokbogi-secret --from-env-file="$SECRET_ENV" \
    --dry-run=client -o yaml | $KUBECTL apply -f -
$KUBECTL apply -f 01-config.yaml

if [ "$DB_MODE" = local ]; then
    info "PostgreSQL (DATABASE_URL=local)"
    $KUBECTL apply -f 10-postgres.yaml
    $KUBECTL -n "$NS" rollout status statefulset/postgres --timeout=300s
else
    info "바깥 DB를 씁니다 (PostgreSQL 은 올리지 않음)"
    if $KUBECTL -n "$NS" get statefulset postgres >/dev/null 2>&1; then
        warn "예전에 올린 postgres StatefulSet 이 남아 있습니다. 데이터를 옮겼다면 kubectl -n $NS delete -f 10-postgres.yaml 로 내리세요 (PVC는 따로 지워야 지워집니다)."
    fi
fi

info "API · 웹 · Ingress (api:$API_TAG, web:$WEB_TAG)"
render 20-api.yaml 30-web.yaml 40-ingress.yaml | $KUBECTL apply -f -

# 태그가 그대로(latest)면 yaml 이 바뀌지 않아 apply 만으로는 새 이미지를 받지 않는다
[ "$API_TAG" = latest ] && $KUBECTL -n "$NS" rollout restart deployment/meokbogi-api
[ "$WEB_TAG" = latest ] && $KUBECTL -n "$NS" rollout restart deployment/meokbogi-web

$KUBECTL -n "$NS" rollout status deployment/meokbogi-api --timeout=300s
$KUBECTL -n "$NS" rollout status deployment/meokbogi-web --timeout=300s

cat <<MSG

$(printf '\033[32m✓ 올렸습니다.\033[0m')
  처음이면 관리자 계정을 만드세요:
    $KUBECTL -n $NS exec -it deploy/meokbogi-api -- python manage.py createsuperuser
MSG
