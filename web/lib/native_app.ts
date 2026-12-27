// 먹보기 안드로이드 앱(app/App.tsx) 안에서 열렸을 때 앱과 주고받기.
// - 앱이 페이지마다 처음에 window.MeokbogiApp = {version, code, canUpdate} 를 넣는다
// - 웹 → 앱: ReactNativeWebView.postMessage(JSON) · 앱 → 웹: window 의 'meokbogi-app' 이벤트

export type NativeAppInfo = {version: string; code: number; canUpdate: boolean}
export type UpdateCheckResult = "latest" | "update" | "error" | "off"

type AppWindow = Window & {
    MeokbogiApp?: NativeAppInfo
    ReactNativeWebView?: {postMessage: (data: string) => void}
}

/** 앱 안이면 앱 버전, 아니면 null */
export function nativeApp(): NativeAppInfo | null {
    if (typeof window === "undefined") return null
    const w = window as AppWindow
    return w.MeokbogiApp && w.ReactNativeWebView ? w.MeokbogiApp : null
}

/** 앱에 '지금 업데이트 확인'을 부탁하고 결과를 기다린다. 새 버전이면 앱이 위에 받기·설치 카드를 띄운다 */
export function checkAppUpdate(timeoutMs = 15000): Promise<UpdateCheckResult> {
    const bridge = (window as AppWindow).ReactNativeWebView
    if (!bridge) return Promise.resolve("off")
    return new Promise((resolve) => {
        const done = (result: UpdateCheckResult) => {
            window.removeEventListener("meokbogi-app", onEvent)
            clearTimeout(timer)
            resolve(result)
        }
        const onEvent = (e: Event) => {
            const d = (e as CustomEvent<{type?: string; result?: UpdateCheckResult}>).detail
            if (d?.type === "update-check" && d.result) done(d.result)
        }
        const timer = setTimeout(() => done("error"), timeoutMs)
        window.addEventListener("meokbogi-app", onEvent)
        bridge.postMessage(JSON.stringify({type: "update-check"}))
    })
}
