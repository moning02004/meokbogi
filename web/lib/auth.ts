import {apiRequest, refreshAccessToken} from "@/lib/api";
import {pauseSsoAuto} from "@/lib/sso_auto";

export const authLogout = async () => {
    await apiRequest.delete("/auth/token").catch(() => null);
    sessionStorage.clear()
    pauseSsoAuto()  // 투게더 연결 앱 안에서 로그아웃해도 곧바로 통합 로그인으로 다시 들어가지 않게
    window.location.replace("/login")
}

// 자동로그인: httpOnly refreshtoken 쿠키가 브라우저에 남아있으면(만료 전이면) 그걸로 access 토큰을 새로 받아온다.
// 쿠키는 JS에서 읽을 수 없으므로 존재 여부를 미리 확인하지 않고, 그냥 refresh를 시도해서
// 서버 응답(성공/401)으로만 판단한다.
export const attemptAutoLogin = async (): Promise<boolean> => {
    const result = await refreshAccessToken()
    return result !== null
}
