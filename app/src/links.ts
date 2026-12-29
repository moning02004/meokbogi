// 주소 규칙 (앱 화면과 떨어진 순수 함수 — npm test 로 확인).

/** 사람이 넣은 주소 → 'https://호스트[:포트][/경로]' (끝 / 없이). 이상하면 null. 집 안 서버(http://192.168…)도 받는다. */
export function normalizeAddress(input: string): string | null {
  let s = (input ?? '').trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  const m = /^(https?):\/\/([^\s/?#@]+)(\/[^\s?#]*)?$/i.exec(s);
  if (!m) return null;
  const host = m[2].toLowerCase();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$|^\[[0-9a-f:]+\](:\d{1,5})?$/.test(host) || host.startsWith('.') || host.includes('..')) return null;
  const path = (m[3] ?? '').replace(/\/+$/, '');
  return `${m[1].toLowerCase()}://${host}${path}`;
}

/** 'scheme://호스트[:포트]' (소문자). http 의 :80·https 의 :443 은 뗀다 */
export function originOf(url: string): string | null {
  const m = /^(https?):\/\/([^/?#\s@]+)/i.exec(url ?? '');
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  let host = m[2].toLowerCase();
  if ((scheme === 'https' && host.endsWith(':443')) || (scheme === 'http' && host.endsWith(':80'))) host = host.replace(/:\d+$/, '');
  return `${scheme}://${host}`;
}

/** 웹뷰 안에서 그대로 다녀도 되는 주소: 먹보기 웹과 같은 곳(origin)만 */
export function sameOrigin(url: string, base: string): boolean {
  const a = originOf(url);
  return !!a && a === originOf(base);
}

/** 통합 로그인 시작 주소 (API /auth/oidc/start) — 여기서부터 먹보기 웹으로 돌아올 때까지는 IdP 로그인 화면도 앱 안에서 연다 */
export function isAuthStart(url: string): boolean {
  return /^https?:\/\/[^/?#]+(\/[^?#]*)?\/auth\/oidc\/start([?#]|$)/i.test(url ?? '');
}

/**
 * 웹뷰가 열려는 주소를 어떻게 할지: 안에서(inside) / 바깥 브라우저·다른 앱(outside) / 막기(block).
 * signingIn = 통합 로그인 중(isAuthStart 를 지난 뒤 먹보기 웹으로 돌아오기 전) — 그동안은 http(s) 를 앱 안에서 (쿠키가 앱에 남게)
 */
export function routeRequest(url: string, base: string, signingIn = false): 'inside' | 'outside' | 'block' {
  if (sameOrigin(url, base)) return 'inside';
  if ((signingIn || isAuthStart(url)) && /^https?:\/\//i.test(url)) return 'inside';
  if (/^about:(blank|srcdoc)$/i.test(url) || /^(data|blob):/i.test(url)) return 'inside'; // 페이지가 만든 내용(다운로드·미리보기)
  if (/^(https?|tel|mailto|sms|geo|intent|nmap|kakaomap|kakaotalk|market):/i.test(url)) return 'outside';
  return 'block'; // javascript:, file:, content: 같은 것
}

/**
 * 앱 주소(meokbogi://…) → 먹보기 웹에서 열 경로. 호스트는 절대 받지 않는다 (다른 사이트를 열게 하지 않음).
 *  meokbogi://open → '/'(그냥 앱 열기) · meokbogi://restaurant/12 → '/restaurant/12' · meokbogi:///home?x=1 → '/home?x=1'
 */
export function deepLinkPath(url: string, scheme = 'meokbogi'): string | null {
  const prefix = `${scheme}://`;
  if (!url || url.slice(0, prefix.length).toLowerCase() !== prefix) return null;
  let rest = url.slice(prefix.length);
  if (rest.startsWith('open?')) rest = ''; // meokbogi://open?from=together 도 그냥 열기 (붙은 표시는 fromTogether 로)
  if (rest === 'open' || rest.startsWith('open/') || rest === '') rest = rest.replace(/^open\/?/, '');
  if (!rest.startsWith('/')) rest = `/${rest}`;
  if (rest.startsWith('//') || /[\s\\]/.test(rest)) return null; // //다른호스트 · 이상한 글자
  return rest === '/?' ? '/' : rest;
}

/** 투게더 홈 '연결 앱'이 연 것 (meokbogi://open?from=together) → 로그인 전이면 통합 로그인을 바로 (web/lib/sso_auto.ts) */
export function fromTogether(url: string | null): boolean {
  const q = url?.split('#')[0].split('?')[1] ?? '';
  return q.split('&').includes('from=together');
}

/** 하단 메뉴가 보이는 탭 첫 화면 (web/constants/menus.ts) — 여기서 뒤로는 웹 뒤로가 아니라 '한 번 더 누르면 앱이 닫혀요' (투게더와 같음) */
export const TAB_ROOTS = ['/home', '/play', '/restaurant', '/my-info'];
export const START_PATH = '/home'; // 로그인 안 했으면 웹이 /login 으로 보낸다 (소개 화면은 건너뜀)

export function isTabRoot(url: string, base: string): boolean {
  if (!sameOrigin(url, base)) return false;
  const basePath = /^https?:\/\/[^/?#]+(\/[^?#]*)?/i.exec(base)?.[1] ?? '';
  const path = (/^https?:\/\/[^/?#]+([^?#]*)/i.exec(url)?.[1] ?? '/').slice(basePath.length).replace(/\/+$/, '') || '/';
  return path === '/' || path === '/login' || TAB_ROOTS.includes(path);
}
