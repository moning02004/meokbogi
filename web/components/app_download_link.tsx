"use client"

// 로그인 화면·내정보 설정의 '안드로이드 앱 다운로드' (늘 보이는 링크 — 처음 한 번 뜨는 시트는 app_download_prompt.tsx).
// 먹보기 앱 안(UA MeokbogiApp)과 아이폰에서는 감춘다 (앱이 안드로이드뿐).
import {useSyncExternalStore} from "react"
import {LuChevronRight, LuDownload} from "react-icons/lu"
import {APP_DOWNLOAD_URL} from "@/components/app_download_prompt"

const noop = () => () => undefined
const canDownload = () => !/MeokbogiApp|iPad|iPhone|iPod/i.test(navigator.userAgent)

function useCanDownload() {
    // 서버에서 그릴 때는 기기를 모르므로 감춘다
    return useSyncExternalStore(noop, canDownload, () => false)
}

/** 로그인 화면 아래: 작은 버튼 하나 */
export function AppDownloadButton() {
    if (!useCanDownload()) return null
    return (
        <a href={APP_DOWNLOAD_URL}
           className="mx-auto mt-6 flex w-fit items-center gap-1.5 rounded-full bg-fill px-4 py-2.5 text-[13.5px] font-bold text-ink
                      cursor-pointer sm:hover:bg-fill-hover transition-colors">
            <LuDownload size={15} aria-hidden/>
            안드로이드 앱 다운로드
        </a>
    )
}

/** 내정보 › 설정의 한 줄 */
export function AppDownloadRow() {
    if (!useCanDownload()) return null
    return (
        <a href={APP_DOWNLOAD_URL}
           className="w-full flex items-center justify-between px-4 py-3.5 border-b border-line cursor-pointer sm:hover:bg-fill transition-colors">
            <span className="text-left">
                <span className="block text-[14px] font-semibold text-ink">안드로이드 앱 다운로드</span>
                <span className="block text-[12px] text-ink3">설치하면 새 버전을 앱이 알아서 받아요</span>
            </span>
            <LuChevronRight size={16} className="shrink-0 text-ink3"/>
        </a>
    )
}
