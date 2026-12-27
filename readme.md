# 먹보기 — 먹어보고 기록하고

> "저번에 그 집, 뭐가 맛있었더라?"
>
> 배달·외식 이력을 **장소별 / 메뉴별**로 기록하고, 못 정하는 날엔 **뽑기**로 골라주는 개인용 맛집 아카이브 PWA.

<p>
  <img alt="Django" src="https://img.shields.io/badge/Django-6.0-092E20?logo=django&logoColor=white">
  <img alt="DRF" src="https://img.shields.io/badge/DRF-3.x-A30000?logo=django&logoColor=white">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-compose-2496ED?logo=docker&logoColor=white">
</p>

```bash
curl -fsSL https://raw.githubusercontent.com/moning02004/meokbogi/main/install.sh | bash
```

---

## 1. 왜 만들었나

공개 리뷰의 별점은 결국 남의 취향. 4.5점짜리 집이 나에겐 별로일 수 있고, "그 집은 간장치킨만 시켜야 한다"는 정보는 어느 플랫폼에도 안 남음.

원칙은 하나 — **내가 먹어본 것만** 기록.

| 흔한 문제 | 먹보기의 해결                                                                |
| --- |------------------------------------------------------------------------------|
| 집·회사·본가에서 주문 가능한 가게가 다른데 목록이 섞임 | **장소(Zone)** 단위로 음식점 완전 분리                                       |
| 가게 단위 평점으로는 무엇을 시켜야 할지 알 수 없음 | 리뷰를 **메뉴 단위**로 남기고 메뉴별 만족도 집계                             |
| 별 5개 중 3개? 매번 고민되고 기준도 흔들림 | **만족 / 보통 / 실망** 3단계로 기록 부담 최소화                                |
| 결국 매번 먹던 집만 시킴 | 카테고리 **카드 뽑기**로 메뉴를 정하고, 그 메뉴를 파는 내 가게 목록으로 연결 |

---

## 2. 주요 기능

| 기능 | 설명 |
| --- | --- |
| 장소 관리 | 집·회사·본가처럼 장소별로 음식점을 나눔. 처음 장소를 만들 때 기본 카테고리 14개(한식/일식/중식/동남아/인도/양식/치킨/피자/햄버거/족발·보쌈/회/찜·탕/분식/돈까스) 생성 |
| 장소 같이 쓰기 | 장소마다 **아이디로 구성원을 추가**해 음식점·지점·리뷰·사진을 같이 씀 (내정보 › 장소 관리). 리뷰에는 쓴 사람이 붙고 남의 리뷰는 못 고침. 장소 이름 바꾸기·지우기와 구성원 관리는 만든 사람만, 구성원은 언제든 나갈 수 있음(남긴 리뷰는 남음). 카테고리는 만든 사람 것을 같이 씀 |
| 카테고리 | 사용자에게 한 벌. 어느 장소에서든 같은 카테고리를 쓰고, 음식점 하나에 여러 개 붙일 수 있음 (분식 + 돈까스) |
| 홈 대시보드 | 등록 음식점 수, 총 리뷰 수, **이번 달 방문 횟수**, 최근 먹은 곳 / 믿고 먹는 곳 / 오랜만에 가볼 곳 |
| 통계 | 홈 카드에 최근 6개월 주문 막대, 눌러서 들어가는 통계 화면에 **월별 주문(최근 12개월)**, 고른 달의 **달력(기록한 날)과 날짜별 목록**, **많이 먹은 카테고리 순위** |
| 음식점 기록 | 등록·수정·삭제, 지점(같은 브랜드의 역삼점·본점), 방문일·메뉴·한줄평·만족도를 바텀시트로 기록, "또 먹었어요" |
| 리뷰 사진 | 리뷰마다 사진 6장까지. 고르는 즉시 기기에서 줄여(긴 변 1600px, 워커에서) 뒤에서 올려 두므로 저장할 때 기다리지 않음. 서버가 다시 그려 위치(GPS) 같은 EXIF를 지우고 webp 본 사진·작은 사진으로 저장. 목록은 작은 사진만, 누르면 넘겨 보는 크게 보기 |
| 메뉴별 요약 | 같은 가게라도 `간장치킨 최고(3회) / 후라이드 무난(2회)`처럼 메뉴별 집계, 지점별로 거르기 |
| 뽑기 | 카드 셔플로 카테고리를 뽑고, 오래 안 간 곳·만족한 곳일수록 잘 나오게 음식점까지 뽑기 |
| 먹골목 | 먹어본 집을 골라 한마디·권하는 메뉴를 붙인 목록("골목")을 만들고, 로그인 없이 열리는 **링크로 공유**하거나 **A4 팜플렛 PDF**로 받기(모양 네 가지: 차림표·세로 책자·한 장 목록·영수증, 공개 중이면 표지에 QR). 주문 횟수가 "N번 먹음"으로 찍히고, 골목마다 **추천 등급(숟가락 1~3개)**을 줄 수 있음. 리뷰 글·만족도·장소 이름은 나가지 않음 |
| 백업 | 내 기록(골목 포함)을 JSON(가져오기 가능)·CSV로 내보내기 |
| 알림 | 웹 푸시. 외부 스케줄러(n8n 등)가 `POST /push/send`로 보냄 |
| PWA | 홈 화면에 추가하면 주소창 없이 앱처럼 실행, iOS/Android 구분 설치 안내 |

데이터는 `장소 → 음식점(카테고리 태그 여러 개) → 지점 / 메뉴 → 리뷰` 구조. 한 번의 방문에서 메뉴별로 여러 건 기록 가능.

---

## 3. 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| Backend | Python 3.13, Django 6, Django REST Framework, SimpleJWT, django-cors-headers |
| Frontend | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, Zustand, TanStack Query, react-hot-toast, vaul |
| Database | PostgreSQL 16 (개발용은 SQLite) |
| Infra | Docker / Docker Compose, Gunicorn + Uvicorn Worker, WhiteNoise, GitHub Actions → GHCR |

---

## 4. 설치

### 4-1. 한 줄 설치

```bash
curl -fsSL https://raw.githubusercontent.com/moning02004/meokbogi/main/install.sh | bash
```

필요한 것은 **Docker와 git** 뿐. 스크립트가 아래 순서로 처리.

| 단계 | 하는 일 |
| --- | --- |
| 1 | Docker / Docker Compose 설치·기동 상태 확인 |
| 2 | 소스 내려받기 (`./meokbogi`, 이미 저장소 안이면 그 디렉터리 사용) |
| 3 | 접속 호스트·포트·관리자 계정 질문 (엔터만 눌러도 기본값 진행) |
| 4 | `.env` 생성 — Django 시크릿 키·DB 비밀번호 자동 생성, `ALLOWED_HOSTS` / `CORS` / refresh 쿠키 정책을 입력한 호스트에 맞춰 자동 설정 |
| 5 | `docker-compose.yaml` 생성 — 웹·API·PostgreSQL 3개 서비스 |
| 6 | 이미지 빌드 및 컨테이너 실행 (DB 준비까지 대기) |
| 7 | DB 마이그레이션 |
| 8 | **관리자 계정 생성** 후 접속 주소·계정 정보 출력 |

끝나면 출력된 주소로 접속해 바로 로그인. 환경변수 세팅이나 계정 생성 같은 추가 작업 없음.

### 4-2. 질문 없이 설치 / 옵션 지정

```bash
# 기본값(localhost:3003, 관리자 admin, 비밀번호 자동 생성)으로 즉시 설치
curl -fsSL https://raw.githubusercontent.com/moning02004/meokbogi/main/install.sh | bash -s -- --yes

# 집안 다른 기기(휴대폰)에서도 접속하도록 LAN IP로 설치
curl -fsSL .../install.sh | bash -s -- --host 192.168.0.10 --admin-user moning --yes
```

| 옵션 | 환경변수 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `--host` | `MEOKBOGI_HOST` | `localhost` | 브라우저로 접속할 호스트명/IP. `http://`를 붙여 넣어도 알아서 분리 |
| `--web-port` | `MEOKBOGI_WEB_PORT` | `3003` | 웹 포트 |
| `--api-port` | `MEOKBOGI_API_PORT` | `3004` | API 포트 |
| `--scheme` | `MEOKBOGI_SCHEME` | `http` | `https`면 refresh 쿠키를 `SameSite=None; Secure`로 자동 전환 |
| `--network` | `MEOKBOGI_NETWORK` | `meokbogi-net` | 도커 네트워크 이름. 이미 있는 네트워크면 새로 만들지 않고 그 네트워크에 연결 |
| `--project` | `MEOKBOGI_PROJECT` | `meokbogi` | compose 프로젝트 이름 = 컨테이너·볼륨 이름의 접두사. 설치 디렉터리 이름과 무관하게 고정되므로 다른 스택과 볼륨이 섞이지 않음 |
| `--dir` | `MEOKBOGI_DIR` | `./meokbogi` | 설치 디렉터리 |
| `--admin-user` | `MEOKBOGI_ADMIN_USER` | `admin` | 관리자 아이디 |
| `--admin-password` | `MEOKBOGI_ADMIN_PASSWORD` | 자동 생성 | 8자 이상. 컨테이너 환경변수로 전달되어 셸 히스토리에 남지 않음 |
| `--admin-name` | `MEOKBOGI_ADMIN_NAME` | `관리자` | 앱에 표시되는 이름 |
| `--yes` | `MEOKBOGI_YES` | — | 질문 없이 기본값으로 진행 |
| `--no-start` | `MEOKBOGI_NO_START` | — | 설정 파일만 생성, 빌드·실행 생략 |

### 4-3. 설치 후

| 항목 | 주소 |
| --- | --- |
| 웹 (PWA) | `http://<호스트>:3003` |
| API | `http://<호스트>:3004` |
| Django Admin | `http://<호스트>:3004/admin/` |

관리는 설치 디렉터리에서.

| 명령 | 설명 |
| --- | --- |
| `docker compose ps` | 상태 확인 |
| `docker compose logs -f api` | API 로그 |
| `docker compose restart` | 재시작 |
| `docker compose down` | 중지 |
| `docker compose down -v` | 중지 + **DB 볼륨까지 삭제** |
| `docker compose up -d --build` | `.env` 수정 후 재적용 |

- **다른 스택과 충돌 회피** — 이미 도커가 돌고 있는 환경 기준. 웹·API 포트가 다른 컨테이너에 잡혀 있으면 **그 컨테이너 이름과 함께 경고** → `--web-port` / `--api-port`로 변경. 네트워크는 `--network`로 지정하고, 이미 있는 네트워크면 `external`로 연결해 compose가 재생성·삭제하지 않음. 프로젝트 이름(`--project`)이 고정이라 **볼륨도 디렉터리 이름에 휩쓸리지 않고 분리**됨.
- **DB 계정 자동 정합** — postgres 볼륨이 이미 다른 계정으로 초기화돼 있으면 `POSTGRES_USER`/`POSTGRES_PASSWORD`는 무시되어 `password authentication failed for user ...` 로 죽음. 기동 직후 컨테이너 내부 소켓으로 접속해 앱 계정·DB를 만들거나 비밀번호를 `.env`와 맞춤. 접속 가능한 계정을 못 찾으면 `.env` 수정 또는 `down -v` 안내를 출력.
- **재실행 안전** — 같은 디렉터리에서 다시 실행하면 기존 시크릿 키와 DB를 유지한 채 재빌드 (관리자 비밀번호만 입력값으로 갱신). 소스 갱신은 `git pull` 후 재실행.
- **직접 만든 설정 보존** — 스크립트가 만들지 않은 `.env` / `docker-compose.yaml`은 덮어쓰지 않고 `.bak.<시각>`으로 백업.
- **API 주소는 빌드 시점 고정** — 웹 번들에 박히는 구조. 호스트·포트 변경 시 `.env` 수정 후 `--build`로 재빌드 필요.

### 4-4. 1.x에서 2.0으로 올리기

2.0은 데이터 구조가 바뀐다 (음식점이 장소에 직접 속하고 카테고리는 여러 개, 메뉴와 지점이 따로 생김).
기존 데이터는 **`migrate` 한 번으로 그대로 옮겨진다**. 1.4.0 구조의 PostgreSQL 16에서 옮긴 뒤 내보낸 기록이
옮기기 전과 같은지, 되돌리면(`migrate restaurant 0009`) 1.4.0 코드가 원래 데이터를 그대로 읽는지까지 확인했다.

```bash
# 0) 올리기 전에 웹 → 내정보 → "백업 파일로 내보내기"로 JSON을 받아 둔다

# 1) 소스 갱신 후 다시 빌드
git pull
docker compose up -d --build

# 2) 알림 보내기 토큰 (install.sh로 새로 설치했다면 이미 있음)
echo "PUSH_API_TOKEN=$(openssl rand -hex 24)" >> .env
docker compose up -d

# 3) 데이터 옮기기
docker compose exec api python manage.py migrate

# 4) (선택) "교촌치킨 역삼점"처럼 지점을 이름에 넣어 따로 등록했던 음식점을 지점으로 옮기기
docker compose exec api python manage.py merge_branches            # 미리보기
docker compose exec api python manage.py merge_branches --apply    # 실제로 옮기기
```

| 바뀌는 것 | 옮겨지는 방식 |
| --- | --- |
| 음식점 → 카테고리 하나 | 음식점은 원래 카테고리의 장소에 속하고, 원래 카테고리 하나가 태그로 붙는다 |
| 장소마다 있던 카테고리 | 사용자 한 벌로 합쳐진다. 장소마다 따로 있던 같은 이름(공백·대소문자 무시, "돈 까스" = "돈까스")은 하나가 되고 음식점 태그도 옮겨진다 |
| 리뷰의 메뉴(글자) | 음식점마다 메뉴 항목이 생기고, 공백·대소문자만 다른 표기는 처음 쓴 표기로 묶인다. 메뉴가 비어 있던 리뷰는 "메뉴 미기재" |
| 지점 | 기존 리뷰는 모두 "지점 없음". 이름에 지점을 넣어 둔 음식점은 4)번으로 옮긴다 (같은 장소에 앞부분 이름의 음식점이 있고 "…점"으로 끝날 때만 후보, "홍콩반점" 같은 가게는 건드리지 않음) |
| 주소 | 화면에서는 빠지지만 DB와 백업 파일에는 그대로 남는다 |

문제가 생기면 `migrate restaurant 0009`로 되돌릴 수 있다. 단, 2.0에서 카테고리를 여러 개 붙인 음식점은 처음 붙인 하나만 남는다.

### 4-5. 쿠버네티스

[`k8s/`](k8s)에 네임스페이스부터 Ingress까지 들어 있다. 웹은 `meokbogi.example.com`, API는 `api.meokbogi.example.com`처럼 **호스트를 나눠** 연다 (API 경로가 웹 화면 경로와 겹친다).

| 파일 | 내용 |
| --- | --- |
| `00-namespace.yaml` | 네임스페이스 `meokbogi` |
| `01-config.yaml` | ConfigMap: 호스트·CORS·쿠키 등 비밀이 아닌 설정 |
| `02-secret.example.yaml` | Secret 모양 (시크릿 키·푸시 토큰·`DATABASE_URL`). 보통은 `deploy.sh`가 `meokbogi.env`로 만든다 |
| `10-postgres.yaml` | PostgreSQL StatefulSet + Service. **`DATABASE_URL=local`일 때만** |
| `20-api.yaml` | 사진 PVC + API Deployment(뜨기 전에 `migrate`) + Service |
| `30-web.yaml` | 웹 Deployment + Service |
| `40-ingress.yaml` | traefik Ingress (http). HTTPS는 앞단 Nginx Proxy Manager가 맡는다 |

```bash
cd k8s
cp meokbogi.env.example meokbogi.env      # 비밀값과 DATABASE_URL 채우기
# 01-config.yaml, 40-ingress.yaml 의 meokbogi.example.com 을 내 도메인으로
./deploy.sh                               # MEOKBOGI_TAG=2.6.0 ./deploy.sh 로 태그 고정
kubectl -n meokbogi exec -it deploy/meokbogi-api -- python manage.py createsuperuser
```

| `DATABASE_URL` | 동작 |
| --- | --- |
| `local` | `10-postgres.yaml`로 클러스터 안에 PostgreSQL을 띄우고 `DB_NAME`/`DB_USER`/`DB_PASSWORD`로 만들고 접속 |
| `postgres://user:password@host:5432/db` | 그 DB에 붙음. PostgreSQL은 띄우지 않음. 비밀번호의 `@ : /`는 `%40 %3A %2F`, `?sslmode=require` 같은 옵션도 그대로 전달 |

- **웹 이미지의 API 주소** — 웹 번들에 빌드 시점으로 들어간다. 릴리스 워크플로의 저장소 secret `NEXT_PUBLIC_API_HOST`를 `https://api.<내 도메인>`으로 맞춰 빌드한 이미지를 쓴다.
- **릴리스** — `main`에 푸시하면 `.github/workflows/deploy.yaml`이 API·웹 이미지(GHCR)와 안드로이드 APK를 함께 만들고, 다 되면 태그와 Release `v{한국 날짜}-{번호}`(예: `v2026.12.26-7`)를 만든다 (APK 첨부). 번호는 날짜와 상관없이 하나씩 올라간다. 하나라도 실패하면 태그를 만들지 않으므로, Release가 있으면 그 태그로 바로 배포할 수 있다: `MEOKBOGI_TAG=v2026.12.26-7 ./deploy.sh`. 문서(`*.md`)만 바뀐 푸시는 건너뛴다.
- **사진 볼륨** — API는 사진을 ReadWriteOnce PVC에 두므로 한 대(`replicas: 1`, `Recreate`)로 돈다. 늘리려면 PVC를 ReadWriteMany로 바꾼다.
- **yaml은 템플릿** — 이미지 태그(`${API_TAG}` `${WEB_TAG}`)를 `deploy.sh`가 채우므로 `kubectl apply -f k8s/`로 바로 올리지 않는다. `deploy.sh`는 이 둘만 바꾼다 (yaml 안의 셸 스크립트 `$i` 등은 그대로).
- **env 파일** — 값을 그대로 쓴 형식과, 특수문자 값을 따옴표로 감싼 docker compose 형식(Wharfline의 .env)을 모두 읽는다.

#### k3s + Nginx Proxy Manager

```
브라우저 ─https→ NPM ─http→ traefik(k3s 노드:80) → 웹 / API
```

| 항목 | 설정 |
| --- | --- |
| NPM | 프록시 호스트 두 개(웹 도메인, API 도메인)를 만들고 둘 다 k3s 노드 IP의 `80`으로 보낸다. 인증서는 NPM에서 받는다. 사진 올리기가 `413`이면 API 프록시 호스트의 Advanced에 `client_max_body_size 16m;` |
| Ingress | `ingressClassName: traefik`, http만. traefik은 요청 크기 제한이 기본으로 없다 |
| 관리자 화면 | traefik이 NPM의 `X-Forwarded-Proto`를 믿지 않아 Django에는 http로 보인다. `/admin` 로그인이 CSRF로 막히지 않게 `01-config.yaml`의 `CSRF_TRUSTED_ORIGINS`에 API의 https 주소를 넣는다 |
| 볼륨 | 기본 StorageClass `local-path`. 데이터는 그 노드의 `/var/lib/rancher/k3s/storage`에 있으므로 노드 디스크를 백업한다 |
| kubectl | k3s에 들어 있다. root가 아닌 계정은 `/etc/rancher/k3s/k3s.yaml`을 `~/.kube/config`로 복사해(소유자를 그 계정으로, 0600) 쓴다 |

#### Wharfline으로 배포

Wharfline의 스크립트 작업으로 `deploy.sh`를 돌린다. 에이전트가 있는 서버(k3s 노드 등)에서 kubectl이 클러스터에 닿으면 된다.

1. **서버 준비** — 실행 계정에 kubeconfig를 둔다 (k3s면 위 표처럼 복사).
2. **새 배포 작업 → 방식: 파일 + 스크립트** — `k8s/` 폴더를 zip으로 올린다 (또는 저장소 자동 채우기). 서비스 경로는 허용 경로 아래(예: `/srv/meokbogi`).
3. **이미지** — `image: …meokbogi-api:${API_TAG}` / `…meokbogi-web:${WEB_TAG}` 줄을 Wharfline이 알아보고 `API`, `WEB` 이미지로 추적한다. 실행 때 `tag@sha256:…`로 고정해 넘긴다.
4. **.env** — `meokbogi.env.example`의 값(`DJANGO_SECRET_KEY`, `PUSH_API_TOKEN`, `DATABASE_URL`, `DB_*`)을 그대로 넣는다. `DATABASE_URL=local`이면 postgres도 같이 올라간다.
5. **스크립트 단계** — 하나면 된다.

   ```bash
   cd "$SERVICE_PATH"
   bash k8s/deploy.sh "$ENV_FILE"
   ```

   `deploy.sh`가 Secret·ConfigMap·(postgres)·API·웹·Ingress를 적용하고 롤아웃이 끝날 때까지 기다린다. 실패하면 단계가 실패로 끝난다.
6. **실행** — 실행할 때 태그를 직접 입력한다 (먹보기 태그는 `2.6.2`처럼 `v`가 없어 Wharfline 기본 자동 배포 규칙에 걸리지 않는다).

---

## 5. 개발 환경에서 실행 (Docker 없이)

DB 설정 없이 **SQLite**로 바로 실행. 터미널 2개 필요.

```bash
# 터미널 A — API (http://localhost:8000)
cd api
python3 -m venv venv && source venv/bin/activate     # Python 3.13
pip install -r requirements.txt
export CORS_ALLOWED_ORIGINS="http://localhost:3000"
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 8000
```

```bash
# 터미널 B — 웹 (http://localhost:3000)
cd web
npm install
echo 'NEXT_PUBLIC_API_HOST=http://localhost:8000' > .env.local
npm run dev
```

| 참고 | 내용 |
| --- | --- |
| 기본 설정 | `DJANGO_SETTINGS_MODULE` 미지정 시 SQLite(`api/db.sqlite3`) 사용 |
| PostgreSQL로 개발 | `DJANGO_SETTINGS_MODULE=meokbogi_api.settings.local` + `DB_NAME`/`DB_USER`/`DB_PASSWORD`/`DB_HOST`/`DB_PORT` |
| 접속 주소 | 개발 설정의 `ALLOWED_HOSTS` 때문에 `127.0.0.1:8000` 대신 **`localhost:8000`** |
| 팜플렛 PDF | 시스템 라이브러리 pango가 필요 (`brew install pango` / `apt install libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0`). 글꼴은 `python scripts/fetch_fonts.py`로 받음. 없으면 `/guides/{id}/pdf`만 `503`이고 나머지는 그대로 동작. Docker 이미지에는 둘 다 들어 있음 |
| npm 스크립트 | `dev`(개발 서버) / `build`(프로덕션 빌드) / `start`(빌드 결과 실행) / `lint` |

### 안드로이드 앱 (`app/`)

먹보기 웹을 감싸는 앱(Expo SDK 58 + 웹뷰). 화면은 웹 그대로이고, 앱은 겉껍질만 맡는다.

| 항목 | 내용 |
| --- | --- |
| 웹 주소 | 빌드 때 `EXPO_PUBLIC_WEB_URL`(예: `https://meokbogi.example.com:3003`). 비우면 처음 켤 때 묻고, 연결이 안 되면 '주소 바꾸기' |
| 이동 | 먹보기 웹 안에서만 다니고, 다른 사이트·지도·전화 링크는 바깥 앱으로 |
| 앱 주소 | `meokbogi://open`(그냥 열기), `meokbogi://restaurant/12`(그 화면) — 다른 앱(예: 투게더 '연결 앱')이 이것으로 연다 |
| 뒤로 | 웹 안에서 뒤로 → 첫 화면이면 '한 번 더 누르면 앱이 닫혀요' |
| 알림 | 웹 푸시는 앱(웹뷰) 안에서는 오지 않는다. 알림이 필요하면 브라우저 홈 화면 앱을 같이 쓴다 |
| 업데이트 | 켤 때·다시 볼 때(6시간에 한 번) `app-latest` 릴리스의 `version.json` 을 본다. 새 버전이면 와이파이에서는 조용히 받아 두고(모바일 데이터면 '받기 · 30MB'), sha256 을 확인한 뒤 위에 '새 버전이 준비됐어요 · 설치' → 안드로이드 설치 화면. 처음 한 번은 '이 출처의 앱 설치 허용'을 켜야 하고, 설치 버튼 한 번은 안드로이드가 꼭 묻는다 (`app/src/updater.tsx`). 내정보 › 설정의 '앱 버전 · 업데이트 확인'으로 바로 확인할 수도 있다 |
| 화면 아래 | 웹뷰를 화면 끝까지 그리고 시스템 바 높이를 CSS 변수 `--app-safe-bottom` 으로 넣는다. 웹은 `--safe-bottom`·`--bar-bottom`(`globals.css`)으로 맞춘다 — 하단 메뉴는 브라우저에서 화면 아래 10px, 앱에서 시스템 바 위 10px (같게 보이게) |

```bash
cd app && npm install
npm run typecheck && npm test          # 타입 검사 · 주소·업데이트 규칙
npx expo run:android                   # 연결한 폰·에뮬레이터에 개발 빌드
```

APK 는 서버 이미지와 같은 릴리스 workflow(`.github/workflows/deploy.yaml`)가 `main` 푸시마다 만들어 Release `v{날짜}-{번호}` 에 `meokbogi-v….apk` 로 붙인다 (versionCode = 태그 번호라 늘 커진다).
같은 때 `app-latest` 릴리스의 `meokbogi.apk`(웹 '앱 다운로드' 링크 — 로그인 화면·내정보·처음 뜨는 안내)와 `version.json`(앱 자동 업데이트)도 새것으로 바꾼다.
저장소 설정 › Secrets and variables › Actions 의 Variables 에 `EXPO_PUBLIC_WEB_URL`, Secrets 에 서명 키(`ANDROID_KEYSTORE_BASE64`·`ANDROID_KEYSTORE_PASSWORD`·`ANDROID_KEY_ALIAS`·`ANDROID_KEY_PASSWORD`, 없으면 디버그 키로 서명).

### 통합 로그인 (OIDC)

Authentik·Keycloak 같은 OIDC IdP 로 로그인한다 (Authorization Code + PKCE, `api/apps/sso/oidc.py`). 설정이 없으면 버튼이 보이지 않는다.

1. IdP 에 앱(클라이언트)을 만든다
   - **Authentik**: Applications › Providers › OAuth2/OpenID Provider (Confidential) → Redirect URI 에 `https://<API 주소>/auth/oidc/callback`, Scopes 에 openid·profile·email. Issuer 는 `https://<authentik>/application/o/<앱 slug>/`
   - **Keycloak**: Clients › Create client (OpenID Connect, Client authentication 켬, Standard flow) → Valid redirect URIs 에 같은 주소. Issuer 는 `https://<keycloak>/realms/<realm>`
2. API `.env`(k8s 는 ConfigMap·Secret)에 `OIDC_ISSUER`·`OIDC_CLIENT_ID`·`OIDC_CLIENT_SECRET`·`OIDC_REDIRECT_URI` 를 넣고 API 만 다시 띄운다 → 로그인 화면에 '통합 로그인'
3. 처음 들어오는 사람은 IdP 의 아이디(`preferred_username`)와 같은 먹보기 아이디, 또는 IdP 가 확인한(`email_verified`) 같은 이메일의 계정과 이어진다. 없으면 새 계정(비밀번호 로그인은 막힘)을 만든다. 두 동작은 `OIDC_LINK_EXISTING`·`OIDC_CREATE_USERS` 로 끈다. 한 번 이어지면 IdP 의 고유 번호(sub)로 찾는다 (관리자 › 통합 로그인에서 보고 끊을 수 있음)
4. 돌아오면 아이디·비밀번호 로그인과 같은 refresh 쿠키를 받는다 → 로그아웃은 먹보기에서만 (IdP 에는 로그인이 남아 다음엔 바로 들어온다)

| 확인하는 것 | |
| --- | --- |
| id_token | IdP 공개키(JWKS) 서명(비대칭만, HS256 거절)·발급자·대상(client_id)·만료·nonce |
| 요청 위조 | state + PKCE, 둘 다 서명한 10분짜리 httponly 쿠키에 |
| 돌아갈 곳 | 먹보기 웹(`PUBLIC_WEB_ORIGIN`, 없으면 첫 `CORS_ALLOWED_ORIGINS`) 안의 경로만 |

앱(`app/`)·투게더 '연결 앱' 웹뷰는 `…/auth/oidc/start` 부터 먹보기로 돌아올 때까지 IdP 화면을 웹뷰 안에서 연다 (쿠키가 앱에 남게).

투게더 '연결 앱'(웹뷰 UA 에 `TogetherApp/…`)으로 열렸는데 로그인 전이면 첫 화면·로그인 화면에서 통합 로그인을 바로 시작한다(`web/lib/sso_auto.ts`). 투게더가 같은 IdP 로 로그인해 두었으면 비밀번호 없이 홈까지 들어온다. 실패해 돌아왔거나(`?sso_error=`) 먹보기에서 직접 로그아웃했으면(다음에 손으로 로그인할 때까지) 자동으로 하지 않는다.

---

## 6. 설계 노트

| 주제 | 선택과 이유                                                                                                                                                                                                              |
| --- |--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 인증 | refresh 토큰은 **httpOnly 쿠키로만** 오가고, 응답 본문에는 access 토큰만 담음. access 20분 / refresh 15일, 재발급 시 refresh 토큰도 회전. 로그아웃은 access 토큰이 만료된 뒤에도 쿠키를 무효화해야 하므로 인증 없이 허용 |
| 토큰 갱신 | 401이면 재발급 후 **원래 요청을 그대로 재시도** → 만료가 화면에 드러나지 않음. 동시 401이나 StrictMode 이중 실행에도 재발급 호출은 1회만 나가도록 진행 중인 요청 공유                                                    |
| 대시보드 집계 | 홈에 필요한 값을 파이썬 루프 없이 한 번에 집계해 N+1 제거. 방문 횟수는 `(음식점, 방문일)` 유니크 개수로 계산 → 한 방문에 메뉴별 리뷰가 여러 건이어도 정확. 목록·상세가 같은 집계를 공유해 화면 간 수치 불일치 차단       |
| 권한 | 모든 조회를 사용자 기준으로 필터링, 카테고리 이동은 대상이 내 장소 소속인지 검증. 전역 기본 권한은 인증 필수 + Throttling·페이지네이션                                                                                   |
| 점수 체계 | 입력은 3단계(만족/보통/실망)로 부담 최소화, 표시는 평균을 `실망·아쉬움·무난·좋음·최고` 5단 라벨로 환산. 가게 평균과 메뉴 평균에 동일 규칙 적용                                                                           |
| 구조·운영 | 라우트 그룹으로 레이아웃 분리, 엔드포인트 중앙 관리, 설정 파일 3단(공통/로컬/운영) 분리, standalone 멀티스테이지 빌드, main 푸시 → 이미지 GHCR 푸시 → 태그·Release                                                                    |

---

## 7. API

- Base URL: `http://<호스트>:3004`
- 인증: `Authorization: Bearer <access_token>` / refresh는 `refreshtoken` httpOnly 쿠키
- **모든 경로에 trailing slash 없음** (`APPEND_SLASH = False`)
- 목록 응답: DRF 표준 페이지네이션 (`count`, `next`, `previous`, `results`, 페이지당 20건)

### 7-1. 엔드포인트

| Method | Endpoint | 인증 | 설명 |
| --- | --- | --- | --- |
| `GET` | `/check` | — | 가입된 사용자 존재 여부 (초기 부트스트랩용) |
| `POST` | `/auth/obtain-token` | — | 로그인. access 토큰 반환 + refresh 쿠키 발급 |
| `POST` | `/auth/refresh-token` | 쿠키 | access 토큰 재발급 (refresh 토큰도 회전) |
| `DELETE` | `/auth/token` | — | 로그아웃. refresh 쿠키 무효화 (`204`) |
| `GET` | `/auth/oidc/config` | — | 통합 로그인 켜짐 여부·버튼 글자 `{enabled, label}` |
| `GET` | `/auth/oidc/start?next=/home` | — | IdP 로그인으로 넘김 (`302`) |
| `GET` | `/auth/oidc/callback` | — | IdP 에서 돌아옴 → refresh 쿠키 + 웹으로 `302` (실패면 웹 `/login?sso_error=…`) |
| `GET` `PATCH` | `/users/me` | ✅ | 내 정보 + 누적 통계 + 앱 버전 / 표시 이름 수정 |
| `PATCH` | `/users/me/password` | ✅ | 비밀번호 변경 (`204`) |
| `GET` | `/users/me/export` | ✅ | 내 기록 내보내기 (JSON, `?type=csv`면 CSV) |
| `POST` | `/users/me/import` | ✅ | JSON 백업 가져오기 (합치기, `?dry_run=1`이면 미리보기) |
| `GET` `POST` | `/zones` | ✅ | 내 장소 목록 / 장소 생성 (처음이면 기본 카테고리 14개 생성) |
| `GET` `PATCH` `DELETE` | `/zones/{zone_pk}` | ✅ | 장소 조회·이름 바꾸기·삭제 |
| `GET` | `/zones/{zone_pk}/dashboard` | ✅ | 홈 대시보드 집계 |
| `GET` | `/zones/{zone_pk}/stats` | ✅ | 통계: 최근 12개월 월별 방문, 카테고리별 방문 |
| `GET` | `/zones/{zone_pk}/stats/{YYYY-MM}` | ✅ | 한 달의 기록: 기록한 날과 그날 간 음식점·메뉴 |
| `GET` `POST` | `/categories` | ✅ | 내 카테고리 목록 / 추가 |
| `GET` `PATCH` `DELETE` | `/categories/{category_pk}` | ✅ | 카테고리 조회·이름 바꾸기·삭제 |
| `GET` | `/categories/{category_pk}/restaurants` | ✅ | 카테고리별로 어느 장소에 어떤 음식점이 있는지 |
| `GET` `POST` | `/zones/{zone_pk}/restaurants` | ✅ | 장소의 음식점 목록 (필터·검색·정렬) / 음식점 등록 |
| `GET` | `/restaurants` | ✅ | 모든 장소의 내 음식점 (검색·정렬, `?rating=good`이면 만족도 좋음 이상만, 장소 이름 포함). 먹골목의 음식점 고르기에서 씀 |
| `GET` | `/zones/{zone_pk}/restaurants/pick` | ✅ | 음식점 하나 뽑기 |
| `GET` `PATCH` `DELETE` | `/restaurants/{restaurant_pk}` | ✅ | 음식점 상세(메뉴별 요약·지점·메뉴 포함) / 수정 / 삭제 |
| `GET` `POST` | `/restaurants/{restaurant_pk}/branches` | ✅ | 지점 목록 / 추가 |
| `GET` `PATCH` `DELETE` | `/restaurants/{restaurant_pk}/branches/{branch_pk}` | ✅ | 지점 조회·이름 바꾸기·삭제 (리뷰는 남고 지점만 비워짐) |
| `GET` `POST` | `/restaurants/{restaurant_pk}/reviews` | ✅ | 리뷰 목록 / 등록 |
| `GET` `PATCH` `DELETE` | `/restaurants/{restaurant_pk}/reviews/{review_pk}` | ✅ | 리뷰 조회·수정·삭제 |
| `GET` `POST` | `/guides` | ✅ | 먹골목: 내 골목 목록 / 골목 만들기 |
| `GET` `PATCH` `DELETE` | `/guides/{guide_pk}` | ✅ | 골목 상세(실린 집 포함) / 제목·소개·추천 등급(`grade` 0~3)·팜플렛 모양(`pamphlet_layout`: `menu`/`booklet`/`list`/`receipt`)·표시 설정 수정 / 삭제 |
| `PUT` | `/guides/{guide_pk}/entries` | ✅ | 실린 집을 순서째로 통째로 저장 (최대 15곳, 집마다 메뉴 3개) |
| `POST` `DELETE` | `/guides/{guide_pk}/share` | ✅ | 공개 주소 만들기 / 공개 끄기 (다시 켜면 새 주소) |
| `GET` | `/guides/{guide_pk}/pdf` | ✅ | 골목을 고른 모양의 A4 팜플렛 PDF로 받기 (공개하지 않은 골목도 됨, 내용은 공개 화면과 같음, 공개 중이면 공개 주소 QR 포함) |
| `GET` | `/public/guides/{token}` | — | 공개 주소로 골목 읽기. 골목에 적은 내용과 가게 이름·카테고리, 설정에 따라 주소·주문 횟수만 나감 |
| `GET` | `/push/config` | ✅ | 푸시 공개키 |
| `POST` `DELETE` | `/push/subscriptions` | ✅ | 이 기기 알림 켜기 / 끄기 |
| `POST` | `/push/test` | ✅ | 내 기기로 시험 알림 |
| `POST` | `/push/send` | 토큰 | 외부 스케줄러용. `Authorization: Bearer <PUSH_API_TOKEN>`, 본문 `{"title", "content"}` |

### 7-2. 인증 / 사용자

| Endpoint | 파라미터 | 위치 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- | --- | --- |
| `POST /auth/obtain-token` | `username` | body | string | ✅ | 아이디 |
| | `password` | body | string | ✅ | 비밀번호. 응답은 `access_token`, `user_id` |
| `POST /auth/refresh-token` | `refreshtoken` | cookie | string | ✅ | 없으면 `400` (`refresh 토큰이 없습니다.`) |
| `PATCH /users/me` | `first_name` | body | string | ✅ | 앱에 표시되는 이름 |
| `PATCH /users/me/password` | `current_password` | body | string | ✅ | 틀리면 `400` |
| | `new_password` | body | string | ✅ | Django 비밀번호 검증 규칙 적용 |
| | `new_password_confirm` | body | string | ✅ | `new_password`와 일치 필요 |

`GET /users/me` 응답 필드: `username`, `first_name`, `zone_count`, `restaurant_count`, `review_count`, `version`, `release_date`, `last_updated_at`

### 7-3. 장소 / 카테고리

| Endpoint | 파라미터 | 위치 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- | --- | --- |
| `POST /zones` | `name` | body | string(100) | ✅ | 장소 이름 (예: `우리집`) |
| `PATCH /zones/{zone_pk}` | `name` | body | string(100) | ✅ | 장소 이름 바꾸기 (만든 사람만, 아니면 `403`) |
| `GET /zones/{zone_pk}/members` | — | — | — | — | 같이 쓰는 사람 `[{id, username, name, is_owner, is_me}]` (만든 사람이 맨 앞) |
| `POST /zones/{zone_pk}/members` | `username` | body | string | ✅ | 아이디로 구성원 추가 (만든 사람만). 없는 아이디·이미 구성원은 `400` |
| `DELETE /zones/{zone_pk}/members/{user_pk}` | — | — | — | — | 구성원 빼기. 만든 사람은 누구든, 구성원은 자기만(= 나가기) |
| `POST /categories` | `keyword`, `zone` | body | string(100), int | ✅, — | 카테고리 이름. 공백·대소문자만 다른 이름은 `400`. `zone` 을 주면 그 장소 만든 사람의 카테고리로 (같이 쓰는 장소에서 음식점을 등록하다 만들 때) |
| `PATCH /categories/{category_pk}` | `keyword` | body | string(100) | ✅ | 이름 바꾸기 |
| `DELETE /categories/{category_pk}` | — | — | — | — | 음식점은 남고 태그만 빠짐. 그 카테고리 하나만 붙은 음식점이 있으면 `400` |

`GET /zones/{zone_pk}/dashboard` 응답 필드

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `id`, `name` | int, string | 장소 |
| `is_owner`, `owner`, `member_count` | bool, string, int | 내가 만든 장소인지, 만든 사람 이름, 구성원 수(만든 사람 빼고). `GET /zones` 에도 있음 |
| `category` | array | 장소 만든 사람의 카테고리 목록 (`id`, `keyword`) |
| `restaurant_count` | int | 등록 음식점 수 |
| `review_count` | int | 리뷰 총 건수 |
| `monthly_visited_count` | int | 이번 달 방문 횟수 (같은 날 여러 리뷰는 1회, 한국 시간 기준) |
| `recent_restaurants` | array | 최근 먹은 곳 |
| `delicious_restaurants` | array | 믿고 먹는 곳 (2회 이상 + 평균 만족도 0.6 이상) |
| `forgotten_restaurants` | array | 오랜만에 가볼 곳 (평균 만족도 0.6 이상 + 30일 넘게 안 감) |

### 7-4. 음식점 / 지점

| Endpoint | 파라미터 | 위치 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- | --- | --- |
| `GET /zones/{zone_pk}/restaurants` | `category` | query | int (여러 번) | — | 카테고리 ID. 여러 개면 하나라도 붙은 음식점 |
| | `search` | query | string | — | 이름 검색 |
| | `sort` | query | string | — | `recent`(기본) / `rating` / `visits` / `name` |
| | `page` | query | int | — | 기본 `1` |
| `POST /zones/{zone_pk}/restaurants` | `name` | body | string(100) | ✅ | 가게(브랜드) 이름 |
| | `category_ids` | body | int[] | ✅ | 내 카테고리 하나 이상 |
| | `description` | body | string(100) | — | 메모 |
| `PATCH /restaurants/{restaurant_pk}` | `name`, `description`, `category_ids` | body | | — | 부분 수정 |
| `GET /restaurants/{restaurant_pk}` | `branch` | query | int \| `none` | — | 메뉴별 요약을 그 지점(또는 지점 없음) 기준으로 |
| `GET /zones/{zone_pk}/restaurants/pick` | `category` | query | int (여러 번) | — | 이 카테고리 안에서 뽑기 |
| | `exclude_disappointing` | query | `0` \| `1` | — | 기본 `1` (실망한 곳 빼기) |
| `POST /restaurants/{restaurant_pk}/branches` | `name` | body | string(100) | ✅ | 지점 이름. 띄어쓰기만 다른 이름은 `400` |

음식점 상세 응답 필드

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `name`, `description` | string | 기본 정보 |
| `categories` | array | 붙은 카테고리 (`id`, `keyword`) |
| `review_avg` | float | 만족도 평균 (`-1.0 ~ 1.0`) → 화면에서 `실망~최고`로 환산 |
| `review_count` | int | 리뷰 총 건수 (지점 거르기와 무관) |
| `ordered_count` | int | 서로 다른 방문일 수 |
| `latest_ordered_at` | date | 최근 방문일 |
| `menu_summaries` | array | 메뉴별 `menu`, `review_avg`, `review_count`, `last_point`, `last_branch` (`?branch=` 기준) |
| `branches` | array | 지점 `id`, `name`, `review_count` |
| `menus` | array | 이 음식점에서 기록한 메뉴 이름과 리뷰 수 |

### 7-5. 리뷰

| Endpoint | 파라미터 | 위치 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- | --- | --- |
| `GET /restaurants/{restaurant_pk}/reviews` | `menu` | query | string | — | 메뉴명 필터 |
| | `branch` | query | int \| `none` | — | 지점 필터 |
| | `page` | query | int | — | 기본 `1` |
| `POST /restaurants/{restaurant_pk}/reviews` | `ordered_at` | body | date(`YYYY-MM-DD`) | ✅ | 방문/주문일 |
| | `point` | body | int | ✅ | `1`(만족) / `0`(보통) / `-1`(실망) |
| | `menu` | body | string(255) | — | 메뉴명. 공백·대소문자만 다른 기존 메뉴가 있으면 그 표기로 합쳐짐 |
| | `branch` | body | int \| null | — | 이 음식점의 지점 |
| | `content` | body | string(255) | — | 한줄평 |
| | `photo_ids` | body | int[] (6개까지) | — | 먼저 올려 둔 사진 id, 보여줄 순서대로. 수정 때 주면 이 목록이 전부가 되고 빠진 사진은 지워짐. 안 주면 그대로 |
| `PATCH .../reviews/{review_pk}` | 위와 같음 | body | | — | 부분 수정 |
| `POST /review-photos` | `file` | multipart | image (15MB까지) | ✅ | 사진 먼저 올리기 → `{id, image, thumbnail, width, height}`. 주소는 `/media/…` (API 기준). 리뷰에 붙이지 않은 사진은 하루 뒤 지워짐 |
| `DELETE /review-photos/{photo_pk}` | | | | | 아직 리뷰에 붙이지 않은 사진 지우기 (`204`) |

리뷰 응답에는 `photos` 배열(위 모양)이 붙는다. `/media/…`는 로그인 없이 열리고(파일 이름이 추측할 수 없는 무작위 값), 1년 캐시된다.

---

## 8. 환경 변수

install.sh가 `.env`에 자동으로 채움. 직접 배포할 때는 저장소 루트의 [`.env.example`](.env.example)을 `.env`로 복사해 채운다.

### API

| 변수 | 기본값 | 필수 | 설명 |
| --- | --- | --- | --- |
| `DJANGO_SETTINGS_MODULE` | 공통 설정(SQLite) | — | `meokbogi_api.settings.local`(Postgres) / `.product`(운영) |
| `DJANGO_SECRET_KEY` | — | 운영 ✅ | 운영 시크릿 키 |
| `DJANGO_ALLOWED_HOSTS` | — | 운영 ✅ | 콤마 구분 **호스트명** 목록 (스킴 없음) |
| `CORS_ALLOWED_ORIGINS` | (빈 값) | 사실상 ✅ | 콤마 구분 프론트 **오리진** (스킴 포함) |
| `CSRF_TRUSTED_ORIGINS` | (빈 값) | — | 관리자 화면 로그인이 믿을 https 주소. TLS를 앞단 프록시가 끝내고 http로 들어올 때 (예: `https://api.meokbogi.example.com`) |
| `DATABASE_URL` | — | — | `postgres://user:password@host:5432/db`면 그 DB에 붙고 아래 `DB_*`는 안 씀. `local`이면 같이 띄운 PostgreSQL(`DB_HOST` 없으면 `postgres`) |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | — | Postgres ✅ | DB 접속 정보 (`DATABASE_URL`이 URL이면 필요 없음) |
| `DB_HOST` / `DB_PORT` | — | — | 예: `postgres` / `5432` |
| `MEDIA_ROOT` | `api/media` | — | 리뷰 사진 저장 경로. 컨테이너에서는 볼륨을 붙인다 (`/app/media`) |
| `REFRESH_COOKIE_SAMESITE` | `Lax` | — | 크로스 사이트면 `None` |
| `REFRESH_COOKIE_SECURE` | `false` | — | HTTPS면 `true` |
| `PUSH_API_TOKEN` | (빈 값) | 알림 ✅ | `POST /push/send` 토큰. 비어 있으면 `503` |
| `PUBLIC_WEB_ORIGIN` | — | — | 푸시 서명 연락처 기본값(https일 때), 팜플렛 PDF의 QR에 넣는 웹 주소. 비우면 QR은 요청을 보낸 웹 앱의 주소로 만듦 |
| `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | 자동 생성 / — | — | 푸시 서명 키와 연락처 (`mailto:` 또는 `https:`) |
| `APP_VERSION` / `APP_RELEASE_DATE` / `APP_LAST_UPDATED_AT` | 코드 기본값 | — | `/users/me`가 반환하는 버전 표기 |
| `OIDC_ISSUER` / `OIDC_CLIENT_ID` | — | 통합 로그인 ✅ | 둘 다 있으면 로그인 화면에 '통합 로그인' 버튼. 아래 [통합 로그인](#통합-로그인-oidc) |
| `OIDC_CLIENT_SECRET` | — | — | 기밀 클라이언트의 비밀값 (공개 클라이언트면 비움, PKCE 는 늘 씀) |
| `OIDC_REDIRECT_URI` | 요청 주소로 만듦 | 프록시 뒤 ✅ | IdP 에 등록한 돌아올 주소 `https://<API>/auth/oidc/callback` |
| `OIDC_LABEL` / `OIDC_SCOPES` | `통합 로그인` / `openid profile email` | — | 버튼 글자 / 요청 범위 |
| `OIDC_LINK_EXISTING` / `OIDC_CREATE_USERS` | `true` / `true` | — | 처음 오는 사람을 같은 아이디·확인된 이메일의 기존 계정과 잇기 / 없으면 새 계정 만들기 |

### Web

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `NEXT_PUBLIC_API_HOST` | ✅ | API 베이스 URL. **빌드 시점**에 번들로 주입 |
| `NEXT_PUBLIC_APP_DOWNLOAD_URL` | — | 안드로이드 브라우저·웹뷰에서 처음 뜨는 '앱 다운로드' 시트의 링크 (**빌드 시점**). 비우면 GitHub 의 `app-latest` 릴리스 APK |
| `API_INTERNAL_HOST` | — | 웹 서버가 API를 부를 주소 (실행 시점). 먹골목 공개 화면(`/g/{token}`)의 링크 미리보기를 서버에서 그릴 때만 씀. 비우면 `NEXT_PUBLIC_API_HOST`로 부르고, 닿지 않으면 브라우저가 대신 읽어서 화면은 그대로 뜨고 미리보기만 기본 문구가 됨 |

---

## 9. 프로젝트 구조

```
.
├── install.sh                          # 한 줄 설치 스크립트
├── api/                                # Django REST Framework
│   ├── meokbogi_api/settings/          # 공통 / 로컬 / 운영 분리
│   └── apps/
│       ├── auth/                       # 토큰 발급·회전·로그아웃, 내 정보, 비밀번호 변경
│       ├── zone/                       # 장소·카테고리·대시보드 집계
│       ├── restaurant/                 # 음식점·지점·메뉴·리뷰, 뽑기, 백업
│       ├── guide/                      # 먹골목: 골라서 건네는 목록, 공개 주소
│       ├── push/                       # 웹 푸시 구독·발송
│       ├── sso/                        # 통합 로그인 (OIDC: Authentik·Keycloak)
│       └── urls.py                     # 전체 라우팅 집약
├── app/                                # 안드로이드 앱 (Expo + 웹뷰, 먹보기 웹을 감쌈)
├── web/                                # Next.js 16 App Router
│   ├── app/                            # 라우트 그룹별 레이아웃 + 페이지, PWA manifest
│   ├── components/                     # 바텀시트·모달·탭바·뽑기 카드 등
│   ├── constants/routeUrl.ts           # 엔드포인트 중앙 관리
│   ├── hooks/useAuthBootstrap.ts       # 자동 로그인 + 미인증 리다이렉트
│   ├── lib/api.ts                      # fetch 래퍼 (토큰 자동 갱신 & 재시도)
│   ├── store/                          # 클라이언트 상태 (세션 단위 유지)
│   └── e2e/                            # Playwright E2E (실제 API + 웹 빌드, 모바일 크기)
├── .env.example                        # 직접 설치할 때 쓰는 설정 예시
└── .github/workflows/                  # ci.yaml (lint·테스트·E2E), deploy.yaml (main 푸시 → 이미지·APK → 태그·Release)
```

---
