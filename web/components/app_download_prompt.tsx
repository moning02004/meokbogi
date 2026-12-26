"use client"

// 휴대폰 브라우저·다른 앱의 웹뷰(투게더 '연결 앱' 등)로 열었을 때 처음에 '앱 다운로드' 시트를 띄운다.
// - 안드로이드에서만 (앱이 안드로이드뿐). PC·아이폰·먹보기 앱 안(UA MeokbogiApp)에서는 안 띄운다
// - '웹으로 계속 보기'/닫기를 누르면 그대로 쓰고, 이 기기에서 7일 동안은 다시 묻지 않는다
// - 받는 사람이 보는 공개 골목(/g/…)에서는 띄우지 않는다
import {useState, useSyncExternalStore} from "react"
import {usePathname} from "next/navigation"
import {Drawer} from "vaul"

// 빌드 때 바꿀 수 있다. 기본은 GitHub 의 '최신 앱' 릴리스(.github/workflows/android.yaml 이 늘 새 APK 로 바꿔 둔다)
export const APP_DOWNLOAD_URL = process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL
    || "https://github.com/moning02004/meokbogi/releases/download/app-latest/meokbogi.apk"
const DISMISS_KEY = "appPromptDismissedAt"
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000

function shouldAsk(): boolean {
    const ua = navigator.userAgent
    if (!/Android/i.test(ua) || /MeokbogiApp/i.test(ua)) return false
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY) || 0)
        return !at || Date.now() - at > DISMISS_MS
    } catch {
        return true
    }
}

const noop = () => () => undefined

export function AppDownloadPrompt() {
    const pathname = usePathname()
    // 서버에서 그릴 때는 false (기기를 모름) → 브라우저에서만 판단
    const ask = useSyncExternalStore(noop, shouldAsk, () => false)
    const [closed, setClosed] = useState(false)
    const open = ask && !closed && !pathname.startsWith("/g/")

    const close = () => {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()))
        } catch {
            // 저장할 수 없으면 이번만 닫는다
        }
        setClosed(true)
    }

    return (
        <Drawer.Root open={open} onOpenChange={(o) => { if (!o) close() }}>
            <Drawer.Portal>
                <Drawer.Overlay className="fixed inset-0 z-40 bg-black/40"/>
                <Drawer.Content
                    aria-describedby="app-prompt-desc"
                    className="fixed bottom-0 left-0 right-0 z-50 mx-auto w-full max-w-[560px] bg-surface rounded-t-[28px] outline-none">
                    <div className="px-6 pt-7 pb-[calc(env(safe-area-inset-bottom)+20px)] flex flex-col items-center text-center">
                        <div className="w-16 h-16 rounded-[20px] bg-accent text-on-accent flex items-center justify-center mb-4">
                            <svg width="30" height="30" viewBox="0 0 120 120" aria-hidden>
                                <g transform="translate(60,60)" fill="currentColor">
                                    <path d="M-22 -28 L-19 -28 L-19 -12 L-17 -8 L-17 28 L-21 28 L-21 -8 L-23 -12 L-23 -28 Z"/>
                                    <rect x="-18.5" y="-28" width="2.6" height="15"/>
                                    <rect x="-14.5" y="-28" width="2.6" height="15"/>
                                    <path d="M13 -28 Q22 -24 22 -12 Q22 -3 15 1 L15 28 L10 28 L10 1 Q6 -1 6 -8 Q6 -20 13 -28 Z"/>
                                </g>
                            </svg>
                        </div>
                        <Drawer.Title className="text-[20px] font-extrabold tracking-tight text-ink">먹보기 앱으로 더 편하게</Drawer.Title>
                        <p id="app-prompt-desc" className="mt-2 text-[14px] leading-relaxed text-ink3">
                            앱을 설치하면 홈 화면에서 바로 열 수 있어요.<br/>지금처럼 웹으로 계속 써도 괜찮아요.
                        </p>
                        <a href={APP_DOWNLOAD_URL} onClick={close}
                           className="w-full mt-6 h-14 rounded-[18px] flex items-center justify-center bg-accent text-on-accent font-bold text-[16px] cursor-pointer active:scale-[0.99] transition-all">
                            앱 다운로드
                        </a>
                        <button onClick={close}
                                className="w-full mt-2 h-12 rounded-[16px] text-[15px] font-semibold text-ink3 cursor-pointer active:bg-fill transition-colors">
                            웹으로 계속 보기
                        </button>
                    </div>
                </Drawer.Content>
            </Drawer.Portal>
        </Drawer.Root>
    )
}
