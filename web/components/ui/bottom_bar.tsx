"use client"

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {useAppRouter} from "@/components/navigation_progress";
import { menuItems } from "@/constants/menus";

// 투게더 앱 탭바와 같은 모양: 화면 아래 떠 있는 둥근 바(양옆 20), 높이 54, 아이콘만(이름은 읽어 주기용),
// 고른 탭은 칸을 꽉 채운 연한 포인트색. 가운데 '음식점등록'은 포인트색 동그라미.
// 아래 간격(--bar-bottom, globals.css): 브라우저는 화면 아래에서 10px(홈 막대가 있으면 그 높이),
// 먹보기 앱은 시스템 바 위로 10px — 브라우저 화면 끝이 시스템 바 위인 것과 똑같이 보이게.
// 먹보기 앱도 같은 규칙 (앱이 시스템 바 높이를 웹에 넣어 준다).
// 바가 내용 위에 떠 있으므로 스크롤 영역 아래에 BOTTOMBAR_SPACE(바 54 + 아래 간격 + 숨 12) 만큼 여백을 둔다.
// scroll-pb: 버튼으로 옮겨 가거나 scrollIntoView 할 때도 바 위에서 멈추게 (바 아래에 가려 눌리지 않던 것)
export const BOTTOMBAR_SPACE =
    "pb-[calc(var(--bar-bottom)+66px)] scroll-pb-[calc(var(--bar-bottom)+66px)]";

export function Bottombar() {
    const router = useAppRouter();
    const pathname = usePathname();

    // 탭을 누르고 나서야 그 화면 코드를 받으면 휴대폰에서 한 박자 늦게 넘어간다. 미리 받아 둔다.
    useEffect(() => {
        menuItems.forEach((item) => router.prefetch(item.path));
    }, [router]);

    return (
        <nav
            aria-label="메뉴"
            className="absolute left-5 right-5 bottom-[var(--bar-bottom)] z-20
                       grid grid-cols-5 h-[54px] p-[5px] rounded-full
                       bg-surface border border-line shadow-[0_6px_24px_rgba(0,0,0,0.10)]"
        >
            {menuItems.map((item) => {
                const isActive = pathname === item.path;
                return (
                    <button
                        key={item.name}
                        onClick={() => router.push(item.path)}
                        aria-label={item.name}
                        aria-current={isActive ? "page" : undefined}
                        className={`group mx-0.5 flex items-center justify-center rounded-full cursor-pointer
                                    transition-colors duration-150 active:scale-95
                                    ${isActive ? "bg-accent-soft text-accent-text" : "text-ink3 sm:hover:bg-fill sm:hover:text-ink"}`}
                    >
                        {item.floating ? (
                            <span className="flex items-center justify-center w-9 h-9 rounded-full bg-accent text-on-accent
                                             transition-colors sm:group-hover:bg-accent-hover">
                                <item.icon size={16}/>
                            </span>
                        ) : (
                            <item.icon size={22}/>
                        )}
                    </button>
                );
            })}
        </nav>
    );
}
