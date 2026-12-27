"use client"

// 내정보 › 설정의 '앱 버전' 줄 — 먹보기 안드로이드 앱 안에서만 보인다.
// '업데이트 확인'을 누르면 앱이 바로 확인하고, 새 버전이면 앱이 화면 위에 받기·설치 카드를 띄운다.
import {useState, useSyncExternalStore} from "react"
import toast from "react-hot-toast"
import {checkAppUpdate, nativeApp, type NativeAppInfo} from "@/lib/native_app"

const noop = () => () => undefined

export function AppUpdateRow() {
    // 서버에서 그릴 때는 앱인지 모르므로 null (앱 안에서 처음 그릴 때 채워진다)
    const app = useSyncExternalStore<NativeAppInfo | null>(noop, nativeApp, () => null)
    const [isChecking, setIsChecking] = useState(false)
    if (!app) return null

    const check = async () => {
        if (isChecking) return
        setIsChecking(true)
        const result = await checkAppUpdate()
        setIsChecking(false)
        if (result === "latest") toast.success("최신 버전이에요")
        else if (result === "update") toast("새 버전이 있어요. 위에서 받아 설치해 주세요")
        else if (result === "off") toast("이 앱은 여기서 업데이트할 수 없어요")
        else toast.error("확인하지 못했어요. 잠시 뒤 다시 해 주세요")
    }

    return (
        <div className="w-full flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
            <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-ink">앱 버전</span>
                <span className="block text-[12px] text-ink3 truncate">{app.version || app.code}</span>
            </span>
            {app.canUpdate ? (
                <button
                    onClick={check}
                    disabled={isChecking}
                    className="shrink-0 text-[13px] font-bold text-ink bg-fill rounded-full px-3.5 py-2 cursor-pointer
                               sm:hover:bg-fill-hover transition-colors disabled:opacity-60 disabled:cursor-default">
                    {isChecking ? "확인 중…" : "업데이트 확인"}
                </button>
            ) : null}
        </div>
    )
}
