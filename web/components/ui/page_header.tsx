// 하위 화면 머리줄 — 투게더 앱의 Header 와 같은 규격: 높이 60, 양옆 12, 뒤로(44 칸, 가는 꺾쇠) + 제목 17 굵게, 오른쪽 자리.
// 탭 화면(홈·뽑기·음식점)은 상단바(top_bar.tsx)가 큰 제목 24 를 쓴다.
import type {ReactNode} from "react";

export function BackIcon({size = 22}: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}
             strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7"/>
        </svg>
    )
}

export const BACK_BUTTON =
    "w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-ink cursor-pointer sm:hover:bg-fill active:bg-fill transition-colors"

export function PageHeader({title, onBack, backLabel = "뒤로", right, className = ""}: {
    title: ReactNode;
    onBack?: () => void;
    backLabel?: string;
    right?: ReactNode;
    className?: string;
}) {
    return (
        <div className={`shrink-0 flex items-center gap-1 h-[60px] px-3 ${className}`}>
            {onBack && (
                <button onClick={onBack} aria-label={backLabel} className={BACK_BUTTON}>
                    <BackIcon/>
                </button>
            )}
            <h1 className={`flex-1 min-w-0 truncate text-[17px] font-bold tracking-tight text-ink ${onBack ? "" : "pl-2"}`}>{title}</h1>
            {right}
        </div>
    )
}
