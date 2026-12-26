"""통합 로그인 (OpenID Connect, Authorization Code + PKCE). Authentik·Keycloak 등 표준 OIDC IdP 면 된다.

흐름: 웹 '통합 로그인' → GET /auth/oidc/start → IdP 로그인 → GET /auth/oidc/callback
     → id_token 서명·발급자·대상·nonce 확인 → 먹보기 사용자 찾기/잇기/만들기
     → 아이디·비밀번호 로그인과 같은 refresh 쿠키를 주고 웹(/home)으로 돌려보낸다. 웹은 켤 때 그 쿠키로 로그인한다.

설정 (환경변수, 바꾸면 API 만 다시 띄우면 된다 — 웹은 /auth/oidc/config 로 버튼을 켠다):
  OIDC_ISSUER          IdP 주소 (예: https://auth.example.com/application/o/meokbogi/ — Authentik,
                       https://sso.example.com/realms/home — Keycloak). 이 값과 OIDC_CLIENT_ID 가 있으면 켜진다
  OIDC_CLIENT_ID       IdP 에 만든 앱(클라이언트) ID
  OIDC_CLIENT_SECRET   (기밀 클라이언트면) 비밀값. 공개 클라이언트면 비움(PKCE 만)
  OIDC_REDIRECT_URI    IdP 에 등록할 돌아올 주소. 비우면 이 요청 주소로 만든다 (https://<API>/auth/oidc/callback).
                       프록시 뒤에서 http 로 보이면 꼭 적는다
  OIDC_LABEL           버튼 글자 (기본 '통합 로그인')
  OIDC_SCOPES          기본 'openid profile email'
  OIDC_CREATE_USERS    처음 오는 사람을 새 사용자로 만들기 (기본 true)
  OIDC_LINK_EXISTING   처음 오는 사람을 같은 아이디(preferred_username)·확인된 같은 이메일의 기존 사용자와 잇기 (기본 true)
"""
import base64
import hashlib
import logging
import os
import secrets
import urllib.parse

import jwt
import requests
from django.conf import settings
from django.contrib.auth.models import User, update_last_login
from django.core import signing
from django.core.cache import cache
from django.db import transaction
from django.http import HttpResponseRedirect
from django.urls import reverse
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken

from apps.sso.models import OidcIdentity

log = logging.getLogger(__name__)

FLOW_COOKIE = "oidc_flow"
FLOW_MAX_AGE = 600  # IdP 에서 10분 안에 돌아와야 한다
FLOW_SALT = "meokbogi.oidc.flow"
DISCOVERY_TTL = 3600
HTTP_TIMEOUT = 10
# 비대칭 서명만 (HS256 은 client_secret 으로 위조할 수 있어 받지 않는다)
ALLOWED_ALGS = ["RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"]
LEEWAY = 60


class OidcError(Exception):
    """웹 /login?sso_error=<code> 로 돌려보낼 이유. code 는 web/components/auth/login_form.tsx 의 SSO_ERRORS 와 같다."""

    def __init__(self, code: str, detail: str = ""):
        super().__init__(detail or code)
        self.code = code


def _flag(name: str, default: bool) -> bool:
    v = os.environ.get(name, "").strip().lower()
    return default if not v else v in ("1", "true", "yes", "on")


def conf() -> dict:
    issuer = os.environ.get("OIDC_ISSUER", "").strip()
    return {
        "issuer": issuer,
        "client_id": os.environ.get("OIDC_CLIENT_ID", "").strip(),
        "client_secret": os.environ.get("OIDC_CLIENT_SECRET", "").strip(),
        "redirect_uri": os.environ.get("OIDC_REDIRECT_URI", "").strip(),
        "label": os.environ.get("OIDC_LABEL", "").strip() or "통합 로그인",
        "scopes": os.environ.get("OIDC_SCOPES", "").strip() or "openid profile email",
        "create_users": _flag("OIDC_CREATE_USERS", True),
        "link_existing": _flag("OIDC_LINK_EXISTING", True),
    }


def enabled(c: dict | None = None) -> bool:
    c = c or conf()
    return bool(c["issuer"] and c["client_id"])


def discovery(issuer: str) -> dict:
    key = "oidc:discovery:" + hashlib.sha256(issuer.encode()).hexdigest()
    doc = cache.get(key)
    if doc:
        return doc
    url = issuer.rstrip("/") + "/.well-known/openid-configuration"
    try:
        r = requests.get(url, timeout=HTTP_TIMEOUT)
        r.raise_for_status()
        doc = r.json()
    except (requests.RequestException, ValueError) as e:
        raise OidcError("unavailable", f"discovery 실패: {e}") from None
    for k in ("authorization_endpoint", "token_endpoint", "jwks_uri"):
        if not doc.get(k):
            raise OidcError("unavailable", f"discovery 에 {k} 가 없음")
    # 문서의 issuer 가 설정과 다르면(끝 / 차이는 허용) 다른 IdP 다
    if doc.get("issuer", "").rstrip("/") != issuer.rstrip("/"):
        raise OidcError("unavailable", f"issuer 불일치: {doc.get('issuer')!r}")
    cache.set(key, doc, DISCOVERY_TTL)
    return doc


def web_origin(request) -> str:
    origin = os.environ.get("PUBLIC_WEB_ORIGIN", "").rstrip("/")
    if origin:
        return origin
    return settings.CORS_ALLOWED_ORIGINS[0].rstrip("/") if settings.CORS_ALLOWED_ORIGINS else ""


def safe_next(value: str | None) -> str:
    """돌아갈 웹 경로: '/…' 만 (다른 사이트로 보내지 않게 — '//x'·'/\\x' 막음)."""
    v = (value or "").strip()
    if not v.startswith("/") or v.startswith("//") or "\\" in v or any(ch in v for ch in "\r\n\t "):
        return "/home"
    return v


def redirect_uri(request, c: dict) -> str:
    return c["redirect_uri"] or request.build_absolute_uri(reverse("oidc-callback"))


def _secure(request) -> bool:
    return request.is_secure() or settings.REFRESH_COOKIE_SECURE


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _to_web(request, path: str = "/home", error: str | None = None) -> HttpResponseRedirect:
    target = web_origin(request) + ("/login?sso_error=" + urllib.parse.quote(error) if error else path)
    resp = HttpResponseRedirect(target)
    resp.delete_cookie(FLOW_COOKIE, samesite="Lax")
    return resp


@api_view(["GET"])
@permission_classes([AllowAny])
def oidc_config(request):
    """웹 로그인 화면이 '통합 로그인' 버튼을 보일지 묻는다."""
    c = conf()
    return Response({"enabled": enabled(c), "label": c["label"] if enabled(c) else None})


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def oidc_start(request):
    c = conf()
    if not enabled(c):
        return _to_web(request, error="disabled")
    try:
        doc = discovery(c["issuer"])
    except OidcError as e:
        log.warning("통합 로그인 시작 실패: %s", e)
        return _to_web(request, error=e.code)
    state, nonce, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    params = {
        "response_type": "code",
        "client_id": c["client_id"],
        "redirect_uri": redirect_uri(request, c),
        "scope": c["scopes"],
        "state": state,
        "nonce": nonce,
        "code_challenge": _b64(hashlib.sha256(verifier.encode()).digest()),
        "code_challenge_method": "S256",
    }
    sep = "&" if "?" in doc["authorization_endpoint"] else "?"
    resp = HttpResponseRedirect(doc["authorization_endpoint"] + sep + urllib.parse.urlencode(params))
    flow = signing.dumps({"s": state, "n": nonce, "v": verifier, "next": safe_next(request.GET.get("next"))},
                         salt=FLOW_SALT, compress=True)
    # IdP 에서 돌아오는 것은 최상위 GET 이라 Lax 쿠키가 따라온다
    resp.set_cookie(FLOW_COOKIE, flow, max_age=FLOW_MAX_AGE, httponly=True, samesite="Lax", secure=_secure(request))
    return resp


oidc_start.cls.throttle_scope = "login"


def verify_id_token(id_token: str, doc: dict, c: dict, nonce: str) -> dict:
    try:
        header = jwt.get_unverified_header(id_token)
    except jwt.PyJWTError:
        raise OidcError("invalid", "id_token 형식") from None
    algs = [a for a in (doc.get("id_token_signing_alg_values_supported") or ALLOWED_ALGS) if a in ALLOWED_ALGS]
    if header.get("alg") not in algs:
        raise OidcError("invalid", f"서명 방식 {header.get('alg')!r}")
    try:
        key = jwt.PyJWKClient(doc["jwks_uri"], cache_keys=True, timeout=HTTP_TIMEOUT).get_signing_key_from_jwt(id_token)
        claims = jwt.decode(id_token, key.key, algorithms=algs, audience=c["client_id"], issuer=doc["issuer"],
                            leeway=LEEWAY, options={"require": ["exp", "iat", "iss", "aud", "sub"]})
    except jwt.PyJWTError as e:
        raise OidcError("invalid", f"id_token 확인 실패: {e}") from None
    if not secrets.compare_digest(str(claims.get("nonce", "")), nonce):
        raise OidcError("invalid", "nonce 불일치")
    aud = claims.get("aud")
    if isinstance(aud, list) and len(aud) > 1 and claims.get("azp") != c["client_id"]:
        raise OidcError("invalid", "azp 불일치")
    return claims


def userinfo(doc: dict, access_token: str | None, sub: str) -> dict:
    """id_token 에 이름·이메일이 없는 IdP 도 있어 userinfo 로 채운다 (실패해도 로그인은 된다). sub 가 다르면 버린다."""
    url = doc.get("userinfo_endpoint")
    if not url or not access_token:
        return {}
    try:
        r = requests.get(url, headers={"Authorization": f"Bearer {access_token}"}, timeout=HTTP_TIMEOUT)
        r.raise_for_status()
        info = r.json()
    except (requests.RequestException, ValueError):
        return {}
    return info if isinstance(info, dict) and info.get("sub") == sub else {}


def _free_username(base: str) -> str:
    base = "".join(ch for ch in base if ch.isalnum() or ch in "@.+-_")[:140] or "user"
    name, n = base, 1
    while User.objects.filter(username=name).exists():
        n += 1
        name = f"{base}{n}"
    return name


@transaction.atomic
def resolve_user(issuer: str, claims: dict, c: dict) -> User:
    sub = str(claims["sub"])
    ident = OidcIdentity.objects.select_related("user").filter(issuer=issuer, subject=sub).first()
    if ident:
        if not ident.user.is_active:
            raise OidcError("inactive")
        ident.last_login_at = timezone.now()
        ident.save(update_fields=["last_login_at"])
        return ident.user

    username = str(claims.get("preferred_username") or "").strip()
    email = str(claims.get("email") or "").strip()
    email_ok = bool(email) and claims.get("email_verified") is True
    user = None
    if c["link_existing"]:
        if username:
            user = User.objects.filter(username=username).first()
        if user is None and email_ok:
            same = list(User.objects.filter(email__iexact=email)[:2])
            user = same[0] if len(same) == 1 else None  # 같은 이메일이 둘이면 잇지 않는다
        if user is not None and OidcIdentity.objects.filter(user=user, issuer=issuer).exists():
            user = None  # 이미 이 IdP 의 다른 계정과 이어진 사용자 → 남의 계정에 붙지 않게
    if user is None:
        if not c["create_users"]:
            raise OidcError("no_account")
        user = User(username=_free_username(username or (email.split("@")[0] if email else "") or f"sso_{sub[:8]}"),
                    first_name=str(claims.get("name") or claims.get("given_name") or username or "")[:150],
                    email=email if email_ok else "")
        user.set_unusable_password()  # 비밀번호 로그인은 막힌다 (통합 로그인으로만)
        user.save()
    elif not user.is_active:
        raise OidcError("inactive")
    OidcIdentity.objects.create(user=user, issuer=issuer, subject=sub, last_login_at=timezone.now())
    return user


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([ScopedRateThrottle])
def oidc_callback(request):
    if request.GET.get("error"):  # 사용자가 취소했거나 IdP 가 거절
        return _to_web(request, error="denied" if request.GET["error"] == "access_denied" else "failed")
    c = conf()
    if not enabled(c):
        return _to_web(request, error="disabled")
    try:
        flow = signing.loads(request.COOKIES.get(FLOW_COOKIE, ""), salt=FLOW_SALT, max_age=FLOW_MAX_AGE)
    except signing.BadSignature:
        return _to_web(request, error="expired")
    if not secrets.compare_digest(request.GET.get("state", ""), flow["s"]) or not request.GET.get("code"):
        return _to_web(request, error="expired")
    try:
        doc = discovery(c["issuer"])
        data = {"grant_type": "authorization_code", "code": request.GET["code"],
                "redirect_uri": redirect_uri(request, c), "client_id": c["client_id"], "code_verifier": flow["v"]}
        auth = (c["client_id"], c["client_secret"]) if c["client_secret"] else None
        try:
            r = requests.post(doc["token_endpoint"], data=data, auth=auth, timeout=HTTP_TIMEOUT,
                              headers={"Accept": "application/json"})
            tokens = r.json()
        except (requests.RequestException, ValueError):
            raise OidcError("unavailable", "토큰 요청 실패") from None
        if r.status_code != 200 or not tokens.get("id_token"):
            raise OidcError("failed", f"토큰 응답 {r.status_code}: {tokens.get('error')}")
        claims = verify_id_token(tokens["id_token"], doc, c, flow["n"])
        claims = {**userinfo(doc, tokens.get("access_token"), str(claims["sub"])), **claims}
        user = resolve_user(doc["issuer"], claims, c)
        update_last_login(None, user)
        refresh = RefreshToken.for_user(user)
    except OidcError as e:
        log.warning("통합 로그인 실패(%s): %s", e.code, e)
        return _to_web(request, error=e.code)
    except Exception:  # 서버 오류 화면 대신 로그인 화면으로 돌려보내고, 원인은 로그에
        log.exception("통합 로그인 처리 중 오류")
        return _to_web(request, error="failed")

    resp = _to_web(request, path=flow.get("next") or "/home")
    resp.set_cookie(key=settings.REFRESH_COOKIE_NAME, value=str(refresh),
                    max_age=int(api_settings.REFRESH_TOKEN_LIFETIME.total_seconds()), httponly=True,
                    samesite=settings.REFRESH_COOKIE_SAMESITE, secure=settings.REFRESH_COOKIE_SECURE)
    return resp


oidc_callback.cls.throttle_scope = "login"
