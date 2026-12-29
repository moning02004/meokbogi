// 주소 규칙 확인: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const src = readFileSync(new URL('../src/links.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { normalizeAddress, originOf, sameOrigin, routeRequest, deepLinkPath, isTabRoot, isAuthStart, fromTogether } = await import(`data:text/javascript,${encodeURIComponent(js)}`);

// 주소 넣기
assert.equal(normalizeAddress('meokbogi.example.com'), 'https://meokbogi.example.com');
assert.equal(normalizeAddress(' HTTPS://Meokbogi.Example.com:3003/ '), 'https://meokbogi.example.com:3003');
assert.equal(normalizeAddress('http://192.168.0.10:3003'), 'http://192.168.0.10:3003');
assert.equal(normalizeAddress('https://a.example/app/'), 'https://a.example/app');
for (const bad of ['', '   ', 'ftp://x.example', 'https://user@x.example', 'javascript:alert(1)', 'https://x..y', 'https://x y', 'https://.x']) {
  assert.equal(normalizeAddress(bad), null, bad);
}

// 같은 곳
assert.equal(originOf('https://A.example:443/x'), 'https://a.example');
assert.ok(sameOrigin('https://a.example/home?x', 'https://a.example'));
assert.ok(sameOrigin('https://a.example:443/', 'https://a.example'));
assert.ok(!sameOrigin('https://a.example.evil.com/', 'https://a.example'));
assert.ok(!sameOrigin('http://a.example/', 'https://a.example'));
assert.ok(!sameOrigin('https://a.example:3004/', 'https://a.example:3003'));

// 웹뷰 요청
const base = 'https://a.example:3003';
assert.equal(routeRequest('https://a.example:3003/restaurant/1', base), 'inside');
assert.equal(routeRequest('about:blank', base), 'inside');
assert.equal(routeRequest('https://map.naver.com/p/entry/place/1', base), 'outside');
assert.equal(routeRequest('tel:0212345678', base), 'outside');
assert.equal(routeRequest('nmap://place?id=1', base), 'outside');
assert.equal(routeRequest('javascript:alert(1)', base), 'block');
assert.equal(routeRequest('file:///etc/passwd', base), 'block');

// 통합 로그인 중에는 API·IdP 도 앱 안에서
assert.ok(isAuthStart('https://api.a.example/auth/oidc/start?next=%2Fhome'));
assert.ok(isAuthStart('http://localhost:8100/auth/oidc/start'));
assert.ok(!isAuthStart('https://api.a.example/auth/oidc/callback?code=1'));
assert.ok(!isAuthStart('https://evil.example/x?u=/auth/oidc/start'));
assert.equal(routeRequest('https://api.a.example/auth/oidc/start?next=/home', base), 'inside');
assert.equal(routeRequest('https://idp.example/realms/home/auth?x', base), 'outside');
assert.equal(routeRequest('https://idp.example/realms/home/auth?x', base, true), 'inside');
assert.equal(routeRequest('javascript:alert(1)', base, true), 'block');

// 앱 주소
assert.equal(deepLinkPath('meokbogi://open'), '/');
assert.equal(deepLinkPath('meokbogi://'), '/');
assert.equal(deepLinkPath('meokbogi://restaurant/12'), '/restaurant/12');
assert.equal(deepLinkPath('meokbogi:///home?x=1'), '/home?x=1');
assert.equal(deepLinkPath('MEOKBOGI://open/play'), '/play');
assert.equal(deepLinkPath('meokbogi:////evil.com'), null);
assert.equal(deepLinkPath('https://evil.com'), null);
assert.equal(deepLinkPath('meokbogi://x\\y'), null);

// 탭 첫 화면 (뒤로 = 앱 닫기 안내)
for (const u of ['https://a.example/home', 'https://a.example/play/', 'https://a.example/restaurant?x=1', 'https://a.example/my-info', 'https://a.example/', 'https://a.example/login']) {
  assert.ok(isTabRoot(u, 'https://a.example'), u);
}
for (const u of ['https://a.example/restaurant/12', 'https://a.example/restaurant/add', 'https://a.example/guides', 'https://b.example/home']) {
  assert.ok(!isTabRoot(u, 'https://a.example'), u);
}
assert.ok(isTabRoot('https://a.example/mb/home', 'https://a.example/mb'));

console.log('links ok');

// 투게더 연결 앱이 연 것
assert.equal(deepLinkPath('meokbogi://open?from=together'), '/');
assert.ok(fromTogether('meokbogi://open?from=together'));
assert.ok(fromTogether('meokbogi://open?x=1&from=together'));
assert.ok(!fromTogether('meokbogi://open'));
assert.ok(!fromTogether('meokbogi://open?from=togetherx'));
assert.ok(!fromTogether(null));
console.log('투게더 표시 ok');
