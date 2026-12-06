"use client"

import {useCallback, useEffect, useState} from "react"
import {createPortal} from "react-dom"
import {LuX} from "react-icons/lu"
import {mediaUrl} from "@/lib/photo"
import {ReviewPhotoType} from "@/types/restaurant"

// 목록에 보이는 칸 수. 넘치면 마지막 칸에 "+N"
const VISIBLE = 4

// 리뷰 목록의 사진 줄. 작은 사진(긴 변 480px)만 받고, 화면에 들어올 때 받는다(lazy).
// 칸 크기가 고정이라 사진이 늦게 와도 목록이 밀리지 않는다.
export function ReviewPhotoStrip({photos}: { photos: ReviewPhotoType[] }) {
    const [openAt, setOpenAt] = useState<number | null>(null)
    if (photos.length === 0) return null
    const shown = photos.slice(0, VISIBLE)
    const more = photos.length - shown.length

    return (
        <>
            <div className="flex gap-1.5 mt-2">
                {shown.map((photo, index) => (
                    <button key={photo.id} type="button" onClick={() => setOpenAt(index)}
                            aria-label={`사진 ${index + 1} 크게 보기`}
                            className="relative w-16 h-16 rounded-[10px] overflow-hidden bg-fill cursor-pointer shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={mediaUrl(photo.thumbnail)} alt="" loading="lazy" decoding="async" draggable={false}
                             width={64} height={64} className="w-full h-full object-cover"/>
                        {more > 0 && index === shown.length - 1 && (
                            <span className="absolute inset-0 bg-black/50 text-white text-[13px] font-bold flex items-center justify-center">
                                +{more}
                            </span>
                        )}
                    </button>
                ))}
            </div>
            {openAt !== null && <PhotoViewer photos={photos} start={openAt} onClose={() => setOpenAt(null)}/>}
        </>
    )
}

// 사진 크게 보기. 넘기기는 브라우저의 스크롤 스냅에 맡겨서 손가락을 따라 부드럽게 움직인다 (자바스크립트 애니메이션 없음).
export function PhotoViewer({photos, start, onClose}: {
    photos: ReviewPhotoType[]
    start: number
    onClose: () => void
}) {
    const [index, setIndex] = useState(start)

    // 처음 열 때 고른 사진 위치로 바로 옮긴다
    const trackRef = useCallback((element: HTMLDivElement | null) => {
        if (element) element.scrollLeft = element.clientWidth * start
    }, [start])

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose()
        }
        // 뒤의 화면이 같이 스크롤되지 않게 막는다
        const overflow = document.body.style.overflow
        document.body.style.overflow = "hidden"
        window.addEventListener("keydown", onKey)
        return () => {
            document.body.style.overflow = overflow
            window.removeEventListener("keydown", onKey)
        }
    }, [onClose])

    return createPortal(
        <div role="dialog" aria-modal="true" aria-label="사진 보기" className="fixed inset-0 z-[70] bg-black flex flex-col">
            <div className="shrink-0 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+8px)] pb-2 text-white">
                <span className="text-[13px] font-bold tabular-nums">{index + 1} / {photos.length}</span>
                <button type="button" onClick={onClose} aria-label="닫기" className="p-2 -m-2 cursor-pointer">
                    <LuX size={22}/>
                </button>
            </div>
            <div
                ref={trackRef}
                onScroll={(event) => {
                    const track = event.currentTarget
                    const next = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1))
                    if (next !== index) setIndex(next)
                }}
                className="flex-1 min-h-0 flex overflow-x-auto snap-x snap-mandatory overscroll-contain [scrollbar-width:none]"
            >
                {photos.map((photo, i) => (
                    <div key={photo.id} className="relative w-full h-full shrink-0 snap-center">
                        {/* 작은 사진을 먼저 깔아 두고 큰 사진이 오면 덮는다. 열자마자 무언가 보인다. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={mediaUrl(photo.thumbnail)} alt="" aria-hidden decoding="async" draggable={false}
                             className="absolute inset-0 w-full h-full object-contain blur-[2px]"/>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={mediaUrl(photo.image)} alt={`사진 ${i + 1}`} decoding="async" draggable={false}
                             loading={Math.abs(i - start) <= 1 ? "eager" : "lazy"}
                             className="absolute inset-0 w-full h-full object-contain"/>
                    </div>
                ))}
            </div>
            <div className="shrink-0 h-[calc(env(safe-area-inset-bottom)+12px)]"/>
        </div>,
        document.body,
    )
}
