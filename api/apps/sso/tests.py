"""통합 로그인(OIDC): 가짜 IdP(테스트용 RSA 키로 서명한 id_token)로 시작 → 돌아오기 → 쿠키·사용자 잇기/만들기와 막아야 할 것들."""
import json
import time
import urllib.parse
from unittest import mock

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from django.conf import settings
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse

from apps.sso import oidc
from apps.sso.models import OidcIdentity

ISSUER = "https://idp.example/realms/home"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
JWK = {**json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(KEY.public_key())), "kid": "k1", "use": "sig", "alg": "RS256"}
DOC = {"issuer": ISSUER, "authorization_endpoint": ISSUER + "/auth", "token_endpoint": ISSUER + "/token",
       "jwks_uri": ISSUER + "/certs", "userinfo_endpoint": ISSUER + "/userinfo",
       "id_token_signing_alg_values_supported": ["RS256"]}
ENV = {"OIDC_ISSUER": ISSUER, "OIDC_CLIENT_ID": "meokbogi", "OIDC_CLIENT_SECRET": "s3cret",
       "OIDC_REDIRECT_URI": "https://api.example/auth/oidc/callback", "PUBLIC_WEB_ORIGIN": "https://web.example"}


class FakeResp:
    def __init__(self, data, status=200):
        self._data, self.status_code = data, status

    def json(self):
        return self._data

    def raise_for_status(self):
        if self.status_code >= 400:
            raise oidc.requests.HTTPError(str(self.status_code))


def id_token(nonce, *, sub="u-1", key=KEY, aud="meokbogi", iss=ISSUER, exp_in=300, alg="RS256", **extra):
    now = int(time.time())
    claims = {"iss": iss, "aud": aud, "sub": sub, "iat": now, "exp": now + exp_in, "nonce": nonce, **extra}
    return jwt.encode(claims, key, algorithm=alg, headers={"kid": "k1"})


@mock.patch.dict("os.environ", ENV)
class OidcFlowTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.userinfo = {}
        self.token_status = 200
        self.claims = {}
        self.posted = []
        p = mock.patch.object(oidc.requests, "get", side_effect=self.fake_get)
        q = mock.patch.object(oidc.requests, "post", side_effect=self.fake_post)
        j = mock.patch.object(jwt.PyJWKClient, "fetch_data", return_value={"keys": [JWK]})
        for x in (p, q, j):
            x.start()
            self.addCleanup(x.stop)

    def fake_get(self, url, **kw):
        if url.endswith("/.well-known/openid-configuration"):
            return FakeResp(DOC)
        if url == DOC["userinfo_endpoint"]:
            return FakeResp({"sub": self.claims.get("sub", "u-1"), **self.userinfo})
        raise AssertionError(url)

    def fake_post(self, url, data=None, auth=None, **kw):
        self.posted.append((url, data, auth))
        token = self.make_token(self.nonce)
        return FakeResp({"id_token": token, "access_token": "at"} if self.token_status == 200 else {"error": "invalid_grant"},
                        self.token_status)

    def make_token(self, nonce):
        return id_token(nonce, **self.claims)

    def start(self, next_path="/home"):
        r = self.client.get(reverse("oidc-start"), {"next": next_path})
        self.assertEqual(r.status_code, 302)
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(r["Location"]).query)
        self.nonce = q["nonce"][0]
        return r, q

    def callback(self, state, **extra):
        return self.client.get(reverse("oidc-callback"), {"code": "c0de", "state": state, **extra})

    def login(self, **claims):
        self.claims = claims
        _, q = self.start()
        return self.callback(q["state"][0])

    def assert_error(self, r, code):
        self.assertEqual(r.status_code, 302)
        self.assertEqual(r["Location"], f"https://web.example/login?sso_error={code}")
        self.assertNotIn(settings.REFRESH_COOKIE_NAME, r.cookies)

    def test_config(self):
        self.assertEqual(self.client.get(reverse("oidc-config")).json(), {"enabled": True, "label": "통합 로그인"})
        with mock.patch.dict("os.environ", {"OIDC_ISSUER": ""}):
            self.assertEqual(self.client.get(reverse("oidc-config")).json(), {"enabled": False, "label": None})

    def test_start_redirects_with_pkce_state_nonce(self):
        r, q = self.start("/restaurant/3")
        self.assertTrue(r["Location"].startswith(ISSUER + "/auth?"))
        self.assertEqual(q["client_id"], ["meokbogi"])
        self.assertEqual(q["redirect_uri"], ["https://api.example/auth/oidc/callback"])
        self.assertEqual(q["code_challenge_method"], ["S256"])
        self.assertEqual(q["scope"], ["openid profile email"])
        self.assertTrue(r.cookies[oidc.FLOW_COOKIE]["httponly"])

    def test_new_person_becomes_user_and_gets_refresh_cookie(self):
        self.userinfo = {"name": "엄마"}
        self.claims = {"preferred_username": "mom", "email": "mom@example.com", "email_verified": True}
        _, q = self.start("/restaurant/3")
        r = self.callback(q["state"][0])
        self.assertEqual(r["Location"], "https://web.example/restaurant/3")
        self.assertTrue(r.cookies[settings.REFRESH_COOKIE_NAME].value)
        user = User.objects.get(username="mom")
        self.assertEqual((user.first_name, user.email), ("엄마", "mom@example.com"))
        self.assertFalse(user.has_usable_password())
        self.assertEqual(OidcIdentity.objects.get().user, user)
        # 토큰 요청: 코드·PKCE·기밀 클라이언트 인증
        url, data, auth = self.posted[0]
        self.assertEqual((url, data["code"], auth), (DOC["token_endpoint"], "c0de", ("meokbogi", "s3cret")))
        self.assertTrue(data["code_verifier"])
        # 그 쿠키로 보통 로그인처럼 access 토큰을 받는다
        self.client.cookies[settings.REFRESH_COOKIE_NAME] = r.cookies[settings.REFRESH_COOKIE_NAME].value
        self.assertEqual(self.client.post(reverse("refresh-token")).status_code, 200)

        # 두 번째부터는 sub 로 같은 사람 (아이디가 바뀌어도)
        r = self.login(preferred_username="mom-renamed")
        self.assertEqual(r["Location"], "https://web.example/home")
        self.assertEqual(User.objects.count(), 1)

    def test_links_existing_user_by_username_or_verified_email(self):
        dad = User.objects.create_user("dad", password="pw-123456")
        self.login(sub="d-1", preferred_username="dad")
        self.assertEqual(OidcIdentity.objects.get(subject="d-1").user, dad)
        self.assertTrue(User.objects.get(pk=dad.pk).has_usable_password())  # 비밀번호 로그인도 그대로

        son = User.objects.create_user("son", password="pw-123456", email="Son@Example.com")
        self.login(sub="s-1", preferred_username="junior", email="son@example.com", email_verified=True)
        self.assertEqual(OidcIdentity.objects.get(subject="s-1").user, son)

    def test_unverified_email_does_not_link(self):
        User.objects.create_user("grandma", password="pw-123456", email="g@example.com")
        self.login(sub="g-1", preferred_username="nana", email="g@example.com", email_verified=False)
        self.assertEqual(OidcIdentity.objects.get(subject="g-1").user.username, "nana")

    def test_does_not_take_over_user_already_linked_to_another_subject(self):
        dad = User.objects.create_user("dad", password="pw-123456")
        OidcIdentity.objects.create(user=dad, issuer=ISSUER, subject="d-1")
        self.login(sub="intruder", preferred_username="dad")
        self.assertEqual(OidcIdentity.objects.get(subject="intruder").user.username, "dad2")

    def test_no_create_and_inactive(self):
        with mock.patch.dict("os.environ", {"OIDC_CREATE_USERS": "false"}):
            self.assert_error(self.login(sub="x", preferred_username="stranger"), "no_account")
        u = User.objects.create_user("aunt", password="pw-123456", is_active=False)
        self.assert_error(self.login(sub="a", preferred_username="aunt"), "inactive")
        self.assertFalse(OidcIdentity.objects.filter(user=u).exists())

    def test_rejects_bad_tokens(self):
        for claims in ({"key": OTHER_KEY}, {"aud": "someone-else"}, {"iss": "https://evil.example"}, {"exp_in": -600}):
            self.assert_error(self.login(**claims), "invalid")
        # nonce 가 다른 토큰 (다른 로그인의 것을 끼워 넣기)
        self.make_token = lambda nonce: id_token("other-nonce")
        self.assert_error(self.login(), "invalid")
        self.assertEqual(User.objects.count(), 0)

    def test_rejects_hs256_signed_with_client_secret(self):
        self.make_token = lambda nonce: jwt.encode({"iss": ISSUER, "aud": "meokbogi", "sub": "h", "nonce": nonce,
                                                    "iat": int(time.time()), "exp": int(time.time()) + 300},
                                                   "s3cret-padding-to-32-bytes-long!!", algorithm="HS256")
        self.assert_error(self.login(), "invalid")

    def test_state_and_flow_cookie_checks(self):
        _, q = self.start()
        self.assert_error(self.callback("wrong-state"), "expired")
        self.client.cookies.pop(oidc.FLOW_COOKIE)
        self.assert_error(self.callback(q["state"][0]), "expired")

    def test_idp_error_and_failed_token_exchange(self):
        _, q = self.start()
        self.assert_error(self.callback(q["state"][0], error="access_denied"), "denied")
        self.token_status = 400
        self.assert_error(self.login(), "failed")

    def test_next_must_be_local_path(self):
        for bad in ("//evil.example", "https://evil.example", "/\\evil.example", "home"):
            self.assertEqual(oidc.safe_next(bad), "/home", bad)
        self.assertEqual(oidc.safe_next("/play?x=1"), "/play?x=1")

    def test_disabled(self):
        with mock.patch.dict("os.environ", {"OIDC_CLIENT_ID": ""}):
            r = self.client.get(reverse("oidc-start"))
        self.assert_error(r, "disabled")
