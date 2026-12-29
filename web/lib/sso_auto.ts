import {API_HOST} from "@/constants/api";

// 투게더 '연결 앱'(웹뷰, UA 에 TogetherApp/…)으로 열렸거나, 투게더가 먹보기 앱을 열었는데(meokbogi://open?from=together)
// 로그인이 안 돼 있으면 통합 로그인을 바로 시작한다. 먹보기 앱은 쿠키가 따로라 처음 한 번은 IdP 비밀번호를 묻는다.
// 투게더가 같은 IdP(Authentik)로 로그인해 두었으면 비밀번호 없이 IdP 를 지나 홈으로 들어온다.
// - 실패해서 돌아왔으면(?sso_error=…) 다시 시작하지 않는다 (무한 반복 막기)
// - 먹보기에서 직접 로그아웃했으면 다음에 손으로 로그인할 때까지 자동으로 하지 않는다 (로그아웃이 되게)
const AUTO_OFF_KEY = "ssoAutoOff"

export const inTogetherApp = () => typeof navigator !== "undefined" && /\bTogetherApp\//.test(navigator.userAgent)

// 먹보기 앱(UA MeokbogiApp)을 투게더 '연결 앱'이 열었으면 앱이 sessionStorage 에 시각을 남긴다 (app/App.tsx, 5분만 믿는다)
const FROM_TOGETHER_KEY = "fromTogether"
const openedFromTogether = () => {
    if (typeof navigator === "undefined" || !/\bMeokbogiApp\//.test(navigator.userAgent)) return false
    try {
        const at = Number(sessionStorage.getItem(FROM_TOGETHER_KEY))
        return at > 0 && Date.now() - at < 5 * 60_000
    } catch { return false }
}

export const pauseSsoAuto = () => {
    try { localStorage.setItem(AUTO_OFF_KEY, "1") } catch { /* 저장소를 못 써도 괜찮다 */ }
}

export const resumeSsoAuto = () => {
    try { localStorage.removeItem(AUTO_OFF_KEY) } catch { /* 저장소를 못 써도 괜찮다 */ }
}

/** 시작했으면 true (페이지가 IdP 로 넘어가는 중 → 로딩 화면을 그대로 둔다) */
export const startSsoAutomatically = async (next = "/home"): Promise<boolean> => {
    if (!(inTogetherApp() || openedFromTogether()) || window.location.search.includes("sso_error=")) return false
    try {
        if (localStorage.getItem(AUTO_OFF_KEY)) return false
    } catch { return false }
    const config = await fetch(`${API_HOST}/auth/oidc/config`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    if (!config?.enabled) return false
    try { sessionStorage.removeItem(FROM_TOGETHER_KEY) } catch { /* 한 번만 */ }
    window.location.replace(`${API_HOST}/auth/oidc/start?next=${encodeURIComponent(next)}`)
    return true
}
