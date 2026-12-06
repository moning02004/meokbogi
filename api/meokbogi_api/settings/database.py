"""DB 접속 설정을 환경변수에서 만든다.

DATABASE_URL 하나로 어느 DB를 쓸지 정한다.

- ``DATABASE_URL=postgres://user:password@host:5432/name?sslmode=require``
  → 그 DB에 붙는다. 비밀번호에 @ : / 같은 글자가 있으면 %40 처럼 퍼센트 인코딩한다.
- ``DATABASE_URL=local`` (또는 비어 있음)
  → 같이 띄운 PostgreSQL(docker compose 의 postgres 서비스, 쿠버네티스의 postgres StatefulSet)에
  DB_NAME / DB_USER / DB_PASSWORD 로 붙는다. 호스트는 DB_HOST, local 인데 DB_HOST 가 없으면 ``postgres``.
"""
import os
from urllib.parse import parse_qsl, unquote, urlsplit

from django.core.exceptions import ImproperlyConfigured

POSTGRES_SCHEMES = {"postgres", "postgresql", "pgsql"}

# 요청마다 새로 접속하지 않고 미리 열어 둔 접속을 돌려 쓴다 (psycopg 3 필요).
# ASGI에서는 CONN_MAX_AGE(지속 접속)를 쓰지 말라는 것이 Django 안내라서 풀을 쓴다. 워커마다 풀이 하나씩 생긴다.
POOL = {"min_size": 2, "max_size": 4}


def parse_database_url(url):
    parts = urlsplit(url)
    if parts.scheme not in POSTGRES_SCHEMES:
        raise ImproperlyConfigured(
            f"DATABASE_URL 은 postgres:// 로 시작하거나 local 이어야 합니다 (받은 값의 형식: {parts.scheme or '없음'}://)."
        )
    if not parts.hostname:
        raise ImproperlyConfigured("DATABASE_URL 에 호스트가 없습니다. 예: postgres://user:password@db.example.com:5432/meokbogi")
    name = unquote(parts.path.lstrip("/"))
    # sslmode, connect_timeout 같은 쿼리 값은 psycopg 접속 옵션으로 그대로 넘긴다
    options = dict(parse_qsl(parts.query))
    try:
        port = parts.port
    except ValueError:
        raise ImproperlyConfigured("DATABASE_URL 의 포트가 숫자가 아닙니다.") from None
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": name or unquote(parts.username or ""),
        "USER": unquote(parts.username or ""),
        "PASSWORD": unquote(parts.password or ""),
        "HOST": parts.hostname,
        "PORT": str(port) if port else "",
        "OPTIONS": {**options, "pool": POOL},
    }


def database_from_env(require, env=None):
    """require(name)은 꼭 있어야 하는 환경변수를 읽는다 (없으면 무엇이 빠졌는지 알리고 죽는다)."""
    env = os.environ if env is None else env
    url = env.get("DATABASE_URL", "").strip()
    if url and url.lower() != "local":
        return parse_database_url(url)
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": require("DB_NAME"),
        "USER": require("DB_USER"),
        "PASSWORD": require("DB_PASSWORD"),
        # 비어 있으면 psycopg 가 로컬 소켓으로 붙는다 (DATABASE_URL 없이 쓰던 예전 설정 그대로)
        "HOST": env.get("DB_HOST") or ("postgres" if url else ""),
        "PORT": env.get("DB_PORT") or "",
        "OPTIONS": {"pool": POOL},
    }
