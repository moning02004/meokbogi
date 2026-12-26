import {resumeSsoAuto} from "@/lib/sso_auto";
import {useEffect, useState} from "react";
import {API_HOST} from "@/constants/api";
import {ApiError, apiRequest} from "@/lib/api";
import {useAuthStore} from "@/store/auth";
import {useAppRouter} from "@/components/navigation_progress";

// 통합 로그인(OIDC)이 실패해 돌아왔을 때 (?sso_error=…) — 코드는 api/apps/sso/oidc.py 의 OidcError 와 같다
const SSO_ERRORS: Record<string, string> = {
    denied: "통합 로그인을 취소했어요.",
    expired: "통합 로그인 시간이 지났어요. 다시 눌러 주세요.",
    no_account: "먹보기에 등록되지 않은 계정이에요. 관리자에게 계정을 요청해 주세요.",
    inactive: "사용이 중지된 계정이에요.",
    disabled: "통합 로그인이 꺼져 있어요.",
    unavailable: "통합 로그인 서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.",
    invalid: "통합 로그인 정보를 확인하지 못했어요. 관리자에게 알려 주세요.",
}
const ssoErrorText = (code: string) => SSO_ERRORS[code] ?? "통합 로그인에 실패했어요. 다시 해 주세요."

export const LoginForm = () => {
    const router = useAppRouter()
    const [username, setUsername] = useState<string>("")
    const [password, setPassword] = useState<string>("")
    // 통합 로그인이 실패해 돌아왔으면(?sso_error=…) 그 이유부터 보여 준다
    const [errorMessage, setErrorMessage] = useState<string>(() => {
        const code = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("sso_error")
        return code ? ssoErrorText(code) : ""
    })
    const [isSubmitting, setIsSubmitting] = useState(false)
    const {setAuth} = useAuthStore.getState();
    // 통합 로그인 버튼: API 에 설정(OIDC_ISSUER·OIDC_CLIENT_ID)이 있을 때만 보인다
    const [sso, setSso] = useState<{ label: string } | null>(null)

    useEffect(() => {
        fetch(`${API_HOST}/auth/oidc/config`)
            .then((r) => (r.ok ? r.json() : null))
            .then((c: { enabled: boolean, label: string | null } | null) => setSso(c?.enabled ? {label: c.label || "통합 로그인"} : null))
            .catch(() => setSso(null))
        if (window.location.search.includes("sso_error=")) {
            window.history.replaceState(null, "", window.location.pathname)  // 새로고침해도 다시 뜨지 않게
        }
    }, [])

    const handleLogin = async () => {
        if (isSubmitting) return
        if (!username || !password) {
            setErrorMessage("아이디와 비밀번호를 모두 입력하세요.")
            return;
        }

        setIsSubmitting(true)

        await apiRequest.post<{ access_token: string, user_id: string }>("/auth/obtain-token",
            {body: JSON.stringify({username: username, password: password})}
        ).then((response: { access_token: string, user_id: string }) => {
            setAuth(response.access_token, response.user_id)
            resumeSsoAuto()
            router.push("/home")
        }).catch((error) => {
            // 401만 "계정 정보 틀림"이고, 429(시도 과다)·네트워크 오류는 서버가 준 메시지를 그대로 보여준다
            setErrorMessage(error instanceof ApiError && error.status === 401
                ? "아이디 또는 비밀번호가 올바르지 않아요."
                : (error as Error).message)
            setIsSubmitting(false)
        })
    }

    const handleKeyup = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            handleLogin()
        }
    }

    return (
        <div className="w-full sm:w-[420px] mx-auto bg-surface sm:rounded-3xl overflow-hidden">

            {/* 상단 브랜드 */}
            <div className="flex flex-col items-center justify-center px-6 pt-12 pb-7">
                <div className="w-[60px] h-[60px] rounded-full bg-accent text-on-accent flex items-center justify-center mb-4">
                    <svg width="29" height="29" viewBox="0 0 120 120">
                        <g transform="translate(60,60)" fill="currentColor">
                            <path d="M-22 -28 L-19 -28 L-19 -12 L-17 -8 L-17 28 L-21 28 L-21 -8 L-23 -12 L-23 -28 Z"/>
                            <rect x="-18.5" y="-28" width="2.6" height="15"/>
                            <rect x="-14.5" y="-28" width="2.6" height="15"/>
                            <path d="M13 -28 Q22 -24 22 -12 Q22 -3 15 1 L15 28 L10 28 L10 1 Q6 -1 6 -8 Q6 -20 13 -28 Z"/>
                        </g>
                    </svg>
                </div>
                <div className="text-[23px] font-extrabold text-ink tracking-tight mb-1">먹보기</div>
                <div className="text-[13px] text-ink3 font-semibold">먹어보고 기록하고</div>
            </div>

            {/* 폼 */}
            <div className="px-6 pb-10">
                <label htmlFor="login-username" className="block text-[13px] font-semibold text-ink3 mb-2">아이디</label>
                <input
                    id="login-username"
                    type="text"
                    value={username}
                    onKeyUp={handleKeyup}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    placeholder="아이디를 입력하세요"
                    className="w-full text-[15px] rounded-[14px] px-4 py-3 text-ink bg-fill outline-none focus:ring-2 focus:ring-strong transition-shadow placeholder:text-ink4"
                />

                <label htmlFor="login-password" className="block text-[13px] font-semibold text-ink3 mb-2 mt-4">비밀번호</label>
                <input
                    id="login-password"
                    type="password"
                    value={password}
                    onKeyUp={handleKeyup}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="w-full text-[15px] rounded-[14px] px-4 py-3 text-ink bg-fill outline-none focus:ring-2 focus:ring-strong transition-shadow placeholder:text-ink4"
                />

                {errorMessage && (
                    <div className="mt-3 text-[12.5px] text-danger-text font-semibold">{errorMessage}</div>
                )}

                <button
                    onClick={handleLogin}
                    disabled={isSubmitting}
                    className="w-full mt-6 h-14 rounded-[18px] bg-accent text-on-accent font-bold text-[16px] cursor-pointer sm:hover:bg-accent-hover active:scale-[0.99] transition-all disabled:opacity-60"
                >
                    {isSubmitting ? "로그인 중…" : "로그인"}
                </button>

                {sso && (
                    <>
                        <div className="flex items-center gap-3 my-5 text-[12.5px] font-semibold text-ink4" aria-hidden>
                            <span className="flex-1 h-px bg-line"/>또는<span className="flex-1 h-px bg-line"/>
                        </div>
                        {/* 페이지째 API 로 넘어가 IdP 에서 로그인하고, 돌아오면 /home 이 쿠키로 로그인한다 */}
                        <a
                            href={`${API_HOST}/auth/oidc/start?next=${encodeURIComponent("/home")}`}
                            onClick={resumeSsoAuto}
                            className="w-full h-14 rounded-[18px] flex items-center justify-center gap-2 bg-fill text-ink font-bold text-[16px] cursor-pointer sm:hover:bg-fill-hover active:scale-[0.99] transition-all"
                        >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                                 strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <rect x="4" y="10" width="16" height="11" rx="2.5"/>
                                <path d="M8 10V7a4 4 0 0 1 8 0v3"/>
                            </svg>
                            {sso.label}
                        </a>
                    </>
                )}
            </div>
        </div>
    )
}