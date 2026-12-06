"use client"

import {forwardRef, useState} from "react"
import {Drawer} from "vaul"
import DatePicker from "react-datepicker"
import "react-datepicker/dist/react-datepicker.css"
import {ko} from "date-fns/locale"
import {LuCalendar, LuChevronDown, LuChevronLeft, LuChevronRight} from "react-icons/lu"
import {SentimentKey, SentimentPicker} from "@/components/review/sentiment"
import {useKeyboardInset, useVisibleHeight} from "@/hooks/useVisualViewport"
import {daysSince, formatDate, parseLocalDate, today} from "@/lib/date"
import {normalizeMenu} from "@/lib/menu"
import {PhotoPicker, usePhotoUploads} from "@/components/review/photo_picker"
import {ReviewPhotoType} from "@/types/restaurant"

export interface ReviewDraft {
    ordered_at: string
    // 지점 id. 비어 있으면 지점 구분 없음 (동네 가게)
    branch: number | null
    menu: string
    point: SentimentKey
    content: string
    // 저장할 때 붙일 사진 id (보여줄 순서대로). 시트를 열 때는 비워 두고 initialPhotos로 준다.
    photo_ids?: number[]
}

interface ReviewSheetProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    title: string
    submitLabel: string
    // 열 때마다 이 값으로 폼을 채운다. 부모는 열 때 key를 바꿔서 폼을 새로 만든다.
    initial: ReviewDraft
    // 고치는 리뷰에 이미 붙은 사진
    initialPhotos?: ReviewPhotoType[]
    // 이 음식점에서 전에 기록한 메뉴들 (고르기 · 표기 합치기 안내)
    menus: { menu: string; review_count: number }[]
    // 이 음식점의 지점들과, 그 자리에서 새 지점을 만드는 함수
    branches: { id: number; name: string }[]
    onCreateBranch: (name: string) => Promise<{ id: number; name: string }>
    onSubmit: (draft: ReviewDraft) => Promise<unknown>
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"]

// "오늘 · 10월 1일 (수)" 처럼 읽히는 날짜
const dateLabel = (value: string) => {
    const date = parseLocalDate(value)
    const text = `${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`
    const ago = daysSince(value)
    if (ago === 0) return `오늘 · ${text}`
    if (ago === 1) return `어제 · ${text}`
    if (date.getFullYear() !== new Date().getFullYear()) return `${date.getFullYear()}년 ${text}`
    return text
}

// 날짜 칸. 키보드가 뜨지 않도록 입력창이 아니라 버튼이고, 누르면 달력이 떠서 나온다.
const DateButton = forwardRef<HTMLButtonElement, { label: string; onClick?: () => void }>(
    ({label, onClick}, ref) => (
        <button
            type="button"
            ref={ref}
            onClick={onClick}
            aria-labelledby="review-date-label review-date-value"
            className="w-full flex items-center gap-2 text-[15px] font-semibold text-ink bg-fill rounded-[14px] px-4 py-3 cursor-pointer"
        >
            <LuCalendar size={16} className="text-ink3"/>
            <span id="review-date-value" className="flex-1 text-left">{label}</span>
            <LuChevronDown size={16} className="text-ink3"/>
        </button>
    )
)
DateButton.displayName = "DateButton"

// 리뷰 쓰기·고치기 바텀시트.
// 키보드가 올라오면 시트 전체를 키보드 위로 올려서 저장 버튼이 항상 키보드 바로 위에 있게 한다.
export function ReviewSheet({open, onOpenChange, title, submitLabel, initial, initialPhotos = [], menus, branches, onCreateBranch, onSubmit}: ReviewSheetProps) {
    const uploads = usePhotoUploads(initialPhotos)
    const [orderedAt, setOrderedAt] = useState(initial.ordered_at)
    const [branch, setBranch] = useState<number | null>(initial.branch)
    const [isAddingBranch, setIsAddingBranch] = useState(false)
    const [newBranch, setNewBranch] = useState("")
    const [isCreatingBranch, setIsCreatingBranch] = useState(false)
    const [menu, setMenu] = useState(initial.menu)
    const [point, setPoint] = useState<SentimentKey>(initial.point)
    const [content, setContent] = useState(initial.content)
    const [error, setError] = useState("")
    const [isSaving, setIsSaving] = useState(false)
    // 메뉴 칸을 누르면 그 아래에 고를 수 있는 메뉴 상자가 열린다
    const [isMenuBoxOpen, setIsMenuBoxOpen] = useState(false)

    const keyboardInset = useKeyboardInset()
    const visibleHeight = useVisibleHeight()

    const keyword = menu.trim()
    const key = normalizeMenu(keyword)
    const menuOptions = menus.filter((option) => option.menu && (!key || normalizeMenu(option.menu).includes(key)))
    const exactMatch = menus.some((option) => option.menu === keyword)
    // 띄어쓰기만 다른 기존 메뉴가 있으면 서버가 그 표기로 합쳐서 저장한다. 미리 알려준다.
    const mergeTarget = keyword
        ? menus.find((option) => option.menu !== keyword && normalizeMenu(option.menu) === key)?.menu
        : undefined
    const date = orderedAt || today()

    const createBranch = () => {
        const name = newBranch.trim()
        if (!name || isCreatingBranch) return
        // 띄어쓰기만 다른 지점이 이미 있으면 그걸 고른다
        const existing = branches.find((b) => normalizeMenu(b.name) === normalizeMenu(name))
        if (existing) {
            setBranch(existing.id)
            setNewBranch("")
            setIsAddingBranch(false)
            return
        }
        setIsCreatingBranch(true)
        onCreateBranch(name)
            .then((created) => {
                setBranch(created.id)
                setNewBranch("")
                setIsAddingBranch(false)
            })
            .catch(() => null)
            .finally(() => setIsCreatingBranch(false))
    }

    const chooseMenu = (value: string) => {
        setMenu(value)
        setError("")
        setIsMenuBoxOpen(false)
        // 골랐으면 키보드를 내린다
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    }

    const submit = () => {
        if (isSaving) return
        if (!keyword) {
            setError("드신 메뉴를 입력해주세요.")
            return
        }
        setIsSaving(true)
        // 사진은 고를 때부터 올리고 있다. 아직 올리는 중이면 끝나기를 기다렸다가 함께 저장한다.
        uploads.settle()
            .then((photoIds) => {
                if (photoIds === null) {
                    setError("올리지 못한 사진이 있어요. 다시 시도하거나 빼주세요.")
                    return
                }
                return onSubmit({
                    ordered_at: orderedAt || today(), branch, menu: keyword, point, content: content.trim(),
                    photo_ids: photoIds,
                })
            })
            .finally(() => setIsSaving(false))
    }

    return (
        <Drawer.Root open={open} onOpenChange={onOpenChange} repositionInputs={false}>
            <Drawer.Portal>
                <Drawer.Overlay className="fixed inset-0 z-40 bg-black/40"/>
                <Drawer.Content
                    aria-describedby={undefined}
                    className="fixed left-0 right-0 z-50 mx-auto w-full max-w-[560px] flex flex-col bg-surface rounded-t-[28px] outline-none"
                    style={{
                        bottom: keyboardInset,
                        // 키보드가 떠 있으면 보이는 높이 안에 시트가 다 들어오게 한다
                        maxHeight: visibleHeight ? visibleHeight - 12 : "88dvh",
                    }}
                >
                    <div className="shrink-0 flex flex-col items-center pt-2.5">
                        <div className="w-10 h-1 rounded-full bg-line" aria-hidden/>
                    </div>
                    <div className="shrink-0 flex items-center justify-between px-5 pt-3 pb-2">
                        <Drawer.Title className="text-[16px] font-extrabold text-ink">{title}</Drawer.Title>
                        <Drawer.Close
                            className="text-[12.5px] font-bold text-ink3 cursor-pointer p-2 -m-2 sm:hover:text-ink3 transition-colors">
                            닫기
                        </Drawer.Close>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-3 flex flex-col gap-4">
                        <div>
                            <div id="review-date-label" className="text-[13px] font-semibold text-ink3 mb-2">먹은 날</div>
                            <DatePicker
                                locale={ko}
                                selected={parseLocalDate(date)}
                                maxDate={new Date()}
                                onChange={(value: Date | null) => {
                                    if (value) setOrderedAt(formatDate(value))
                                }}
                                onCalendarOpen={() => setIsMenuBoxOpen(false)}
                                customInput={<DateButton label={dateLabel(date)}/>}
                                wrapperClassName="w-full"
                                // 달력은 버튼 위에 떠서 나온다. 포털로 시트 밖에 그리면 시트가 바깥 클릭을 막으므로
                                // 시트 DOM 안에 그리되, fixed 배치로 스크롤 영역에 잘리지 않게 한다.
                                popperClassName="review-calendar"
                                popperPlacement="bottom-start"
                                popperProps={{strategy: "fixed"}}
                                renderCustomHeader={({date: shown, decreaseMonth, increaseMonth, nextMonthButtonDisabled}) => (
                                    <div className="flex items-center justify-between px-2 py-2">
                                        <button type="button" onClick={decreaseMonth} aria-label="이전 달"
                                                className="w-10 h-10 flex items-center justify-center rounded-full text-ink2 cursor-pointer sm:hover:bg-fill">
                                            <LuChevronLeft size={18}/>
                                        </button>
                                        <span className="text-[15px] font-extrabold text-ink">
                                            {shown.getFullYear()}년 {shown.getMonth() + 1}월
                                        </span>
                                        {/* 미래 날짜는 고를 수 없지만 자리는 지켜서 가운데 정렬이 흔들리지 않게 한다 */}
                                        <button type="button" onClick={increaseMonth} aria-label="다음 달"
                                                disabled={nextMonthButtonDisabled}
                                                className="w-10 h-10 flex items-center justify-center rounded-full text-ink2 cursor-pointer sm:hover:bg-fill disabled:text-line disabled:cursor-default disabled:hover:bg-transparent">
                                            <LuChevronRight size={18}/>
                                        </button>
                                    </div>
                                )}
                            />
                        </div>

                        <div>
                            {branches.length === 0 ? (
                                // 동네 가게처럼 지점이 없는 곳은 고를 게 없으니 추가 링크만 작게 둔다
                                !isAddingBranch && (
                                    <div className="flex items-center gap-2 text-[12px] text-ink3">
                                        <button type="button" onClick={() => setIsAddingBranch(true)}
                                                className="font-bold text-ink3 underline underline-offset-2 cursor-pointer">
                                            + 지점 추가
                                        </button>
                                        <span>프랜차이즈처럼 지점마다 맛이 다르면</span>
                                    </div>
                                )
                            ) : (
                                <>
                                    <div id="review-branch-label" className="text-[13px] font-semibold text-ink3 mb-2">
                                        지점
                                    </div>
                                    <div role="radiogroup" aria-labelledby="review-branch-label" className="flex flex-wrap gap-1.5">
                                        {[{id: null as number | null, name: "지점 없음"}, ...branches].map((option) => {
                                            const active = branch === option.id
                                            return (
                                                <button key={option.id ?? "none"} type="button" role="radio" aria-checked={active}
                                                        onClick={() => setBranch(option.id)}
                                                        className={`px-3 py-1.5 rounded-full text-[13px] font-bold border cursor-pointer transition-colors ${
                                                            active ? "bg-strong text-white border-strong"
                                                                : "bg-fill text-ink2 border-fill"
                                                        }`}>
                                                    {option.name}
                                                </button>
                                            )
                                        })}
                                        {!isAddingBranch && (
                                            <button type="button" onClick={() => setIsAddingBranch(true)}
                                                    className="px-3 py-1.5 rounded-full text-[13px] font-bold border border-dashed border-line-strong text-ink3 cursor-pointer">
                                                + 지점 추가
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}
                            {isAddingBranch && (
                                <div className="flex items-center gap-2 mt-2">
                                    <input
                                        value={newBranch}
                                        onChange={(e) => setNewBranch(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" && !e.nativeEvent.isComposing) createBranch()
                                        }}
                                        autoFocus
                                        maxLength={100}
                                        placeholder="예: 역삼점"
                                        aria-label="새 지점 이름"
                                        className="flex-1 min-w-0 text-[14px] text-ink rounded-[14px] px-3 py-2 bg-fill outline-none focus:ring-2 focus:ring-strong placeholder:text-ink4"
                                    />
                                    <button type="button" onClick={createBranch} disabled={!newBranch.trim() || isCreatingBranch}
                                            className="shrink-0 text-[13px] font-bold text-white bg-strong rounded-xl px-3.5 py-2 cursor-pointer disabled:opacity-40">
                                        {isCreatingBranch ? "추가 중…" : "추가"}
                                    </button>
                                    <button type="button" onClick={() => {
                                        setIsAddingBranch(false)
                                        setNewBranch("")
                                    }} className="shrink-0 text-[12.5px] font-bold text-ink3 px-1 cursor-pointer">
                                        취소
                                    </button>
                                </div>
                            )}
                        </div>

                        <div>
                            <label htmlFor="review-menu" className="block text-[13px] font-semibold text-ink3 mb-2">
                                메뉴 <span className="text-accent-text">*</span>
                            </label>
                            <div className="relative">
                            <input
                                id="review-menu"
                                value={menu}
                                onChange={(e) => {
                                    setMenu(e.target.value)
                                    setError("")
                                    setIsMenuBoxOpen(true)
                                }}
                                onFocus={() => setIsMenuBoxOpen(true)}
                                onBlur={() => setIsMenuBoxOpen(false)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.nativeEvent.isComposing) chooseMenu(menu)
                                }}
                                maxLength={255}
                                placeholder="눌러서 고르거나 직접 입력"
                                enterKeyHint="done"
                                autoComplete="off"
                                role="combobox"
                                aria-autocomplete="list"
                                aria-expanded={isMenuBoxOpen}
                                aria-controls="review-menu-box"
                                className="w-full text-[15px] text-ink rounded-[14px] px-3.5 py-3 bg-fill outline-none focus:ring-2 focus:ring-strong transition-shadow placeholder:text-ink4"
                            />
                            {isMenuBoxOpen && (
                                // 항목을 누를 때 입력칸 포커스가 먼저 빠져 상자가 닫히지 않도록 mousedown 기본 동작을 막는다
                                <div id="review-menu-box" role="listbox" aria-label="메뉴 고르기"
                                     onMouseDown={(e) => e.preventDefault()}
                                     className="absolute left-0 right-0 top-full z-20 mt-1.5 border border-line rounded-xl bg-surface shadow-lg max-h-52 overflow-y-auto">
                                    {keyword && !exactMatch && !mergeTarget && (
                                        <button type="button" role="option" aria-selected={false}
                                                onClick={() => chooseMenu(keyword)}
                                                className="w-full flex items-center justify-between gap-2 px-3.5 py-3 text-left text-[14px] cursor-pointer sm:hover:bg-fill border-b border-line last:border-0">
                                            <span className="font-bold text-ink truncate">&lsquo;{keyword}&rsquo;</span>
                                            <span className="shrink-0 text-[12px] font-bold text-accent-text">새 메뉴로 쓰기</span>
                                        </button>
                                    )}
                                    {menuOptions.map((option) => (
                                        <button key={option.menu} type="button" role="option"
                                                aria-selected={option.menu === keyword}
                                                onClick={() => chooseMenu(option.menu)}
                                                className="w-full flex items-center justify-between gap-2 px-3.5 py-3 text-left text-[14px] cursor-pointer sm:hover:bg-fill border-b border-line last:border-0">
                                            <span className="font-semibold text-ink truncate">{option.menu}</span>
                                            <span className="shrink-0 text-[12px] font-semibold text-ink3">리뷰 {option.review_count}</span>
                                        </button>
                                    ))}
                                    {!keyword && menuOptions.length === 0 && (
                                        <p className="px-3.5 py-3 text-[13px] text-ink3">처음 기록하는 곳이에요. 메뉴 이름을 입력해주세요.</p>
                                    )}
                                </div>
                            )}
                            </div>
                            {mergeTarget && (
                                <p className="mt-1.5 text-[12px] font-semibold text-ink">
                                    &lsquo;{mergeTarget}&rsquo;(으)로 합쳐서 기록돼요.
                                </p>
                            )}
                        </div>

                        <div>
                            <div className="text-[13px] font-semibold text-ink3 mb-2">어땠어요?</div>
                            <SentimentPicker value={point} onChange={setPoint}/>
                        </div>

                        <div>
                            <label htmlFor="review-content" className="block text-[13px] font-semibold text-ink3 mb-2">
                                한줄평 <span className="font-medium text-ink3">(선택)</span>
                            </label>
                            <textarea
                                id="review-content"
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                maxLength={255}
                                rows={2}
                                placeholder="다음에 시킬 때 참고할 한마디"
                                className="w-full text-[14px] text-ink rounded-[14px] px-3.5 py-2.5 bg-fill outline-none focus:ring-2 focus:ring-strong transition-shadow placeholder:text-ink4 resize-none"
                            />
                        </div>

                        <PhotoPicker uploads={uploads}/>
                    </div>

                    {/* 저장 버튼: 시트 맨 아래 = 키보드 바로 위 */}
                    <div
                        className="shrink-0 border-t border-line bg-surface px-5 pt-2.5 flex flex-col gap-1.5"
                        style={{paddingBottom: keyboardInset ? 10 : "calc(env(safe-area-inset-bottom) + 12px)"}}
                    >
                        {error && <p role="alert" className="text-[12px] font-semibold text-danger-text">{error}</p>}
                        <button
                            type="button"
                            onClick={submit}
                            disabled={isSaving}
                            // 누르는 순간 입력칸 포커스가 빠지며 키보드가 내려가 버튼이 움직이지 않도록 포커스를 뺏지 않는다
                            onMouseDown={(e) => e.preventDefault()}
                            className="w-full h-14 rounded-[18px] bg-accent text-on-accent font-bold text-[16px] cursor-pointer sm:hover:bg-accent-hover transition-colors disabled:opacity-50"
                        >
                            {isSaving ? (uploads.isBusy ? "사진 올리는 중…" : "저장 중…") : submitLabel}
                        </button>
                    </div>
                </Drawer.Content>
            </Drawer.Portal>
        </Drawer.Root>
    )
}
