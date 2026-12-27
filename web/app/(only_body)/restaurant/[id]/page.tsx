"use client"

import {BACK_BUTTON, BackIcon} from "@/components/ui/page_header";
import {categoryLabel} from "@/lib/restaurant";

import {Suspense, useCallback, useEffect, useState} from "react"
import {useParams, useRouter} from "next/navigation"
import {useAuthStore} from "@/store/auth"
import {LoadingPage} from "@/components/loading";
import {BRANCH_API, RESTAURANT_API, RESTAURANT_REVIEW_API} from "@/constants/routeUrl";
import {ApiError, apiRequest, errorMessage, toastError} from "@/lib/api";
import {today} from "@/lib/date";
import NotFound from "next/dist/client/components/builtin/not-found";
import {MenuSummaryType, RestaurantReviewType, RestaurantType} from "@/types/restaurant";
import {FaChevronRight} from "react-icons/fa";
import {FiArrowUpLeft} from "react-icons/fi";
import {LuEllipsisVertical, LuPencilLine, LuPlus} from "react-icons/lu";
import toast from "react-hot-toast";
import {getReviewTextBox} from "@/components/ui/review_textbox";
import {ActionDrawer} from "@/components/ui/action_drawer";
import {RestaurantEditSheet} from "@/components/restaurant/restaurant_edit_sheet";
import {AddToGuideSheet} from "@/components/guide/add_to_guide_sheet";
import {SENTIMENTS, SentimentKey} from "@/components/review/sentiment";
import type {ReviewDraft} from "@/components/review/review_sheet";
import {ReviewPhotoStrip} from "@/components/review/review_photos";
import dynamic from "next/dynamic";

// 리뷰 시트는 달력(react-datepicker·date-fns, 200KB 가까이) 때문에 무겁다.
// 상세 화면을 열 때 같이 받으면 화면이 늦게 뜨므로 따로 떼어 두고, 화면이 뜬 뒤 한가할 때 미리 받는다.
const loadReviewSheet = () => import("@/components/review/review_sheet")
const ReviewSheet = dynamic(() => loadReviewSheet().then((module) => module.ReviewSheet), {ssr: false})

// 한줄평이 2줄을 넘으면 "더보기"로 펼칠 수 있게 한다.
// 넘치는지 여부는 ref 콜백에서 실측한다 (effect 안에서 setState 하지 않기 위해).
function ReviewContent({content, className = "text-[13px] text-ink3 mt-0.5 leading-snug"}: {
    content: string
    className?: string
}) {
    const [isExpanded, setIsExpanded] = useState(false)
    const [isOverflowing, setIsOverflowing] = useState(false)

    const measureRef = useCallback((element: HTMLDivElement | null) => {
        if (!element) return
        setIsOverflowing(element.scrollHeight > element.clientHeight + 1)
    }, [])

    return (
        <>
            <div
                ref={measureRef}
                className={`${className} whitespace-pre-wrap ${isExpanded ? "" : "line-clamp-2"}`}
            >
                {content}
            </div>
            {isOverflowing && (
                <button
                    onClick={() => setIsExpanded((prev) => !prev)}
                    className="text-[12px] font-bold text-ink3 mt-0.5 cursor-pointer sm:hover:text-ink transition-colors"
                >
                    {isExpanded ? "접기" : "더보기"}
                </button>
            )}
        </>
    )
}

export default function Page() {
    const {id: restaurantId} = useParams<{ id: string }>()
    const {token} = useAuthStore.getState()
    const router = useRouter()

    const [restaurant, setRestaurant] = useState<RestaurantType | null>(null)
    // 없는 음식점·지워진 음식점이면 로딩 화면에서 멈추지 않고 안내를 보여준다
    const [loadError, setLoadError] = useState<string | null>(null)
    const [menuSummaries, setMenuSummaries] = useState<MenuSummaryType[]>([])

    // 음식점 수정 시트. 열 때마다 seq를 올려 폼을 새로 만든다.
    const [isEditingRestaurant, setIsEditingRestaurant] = useState(false)
    const [editSeq, setEditSeq] = useState(0)
    // 먹골목의 골목에 담기
    const [isGuideSheetOpen, setIsGuideSheetOpen] = useState(false)

    // 지점 거르기: null = 전체, "none" = 지점 없이 남긴 리뷰, 숫자 = 그 지점
    const [selectedBranch, setSelectedBranch] = useState<number | "none" | null>(null)

    // 리뷰 쓰기·고치기 시트. 열 때마다 seq를 올려 폼을 새로 만든다.
    const [sheet, setSheet] = useState<{ review: RestaurantReviewType | null; initial: ReviewDraft; seq: number } | null>(null)
    const [isSheetOpen, setIsSheetOpen] = useState(false)

    // 리뷰 목록 (별도 페이지네이션)
    const [activeTab, setActiveTab] = useState<"menu" | "all">("menu")
    const [menuFilter, setMenuFilter] = useState<string | null>(null)
    const [reviews, setReviews] = useState<RestaurantReviewType[]>([])
    const [reviewCount, setReviewCount] = useState(0)
    const [reviewPage, setReviewPage] = useState(1)
    const [hasMoreReviews, setHasMoreReviews] = useState(false)
    const [isReviewLoading, setIsReviewLoading] = useState(false)

    useEffect(() => {
        if (!token) router.replace("/login")
    }, [token])

    // 상세 조회 (메뉴별 요약 포함)
    // 상세 조회 (메뉴별 요약은 고른 지점 기준)
    const fetchRestaurant = useCallback(() => {
        const retrieve = RESTAURANT_API.retrieve
        const qs = selectedBranch !== null ? `?branch=${selectedBranch}` : ""
        return apiRequest[retrieve.method]<RestaurantType>(`${retrieve.endpoint({
            restaurant: Number(restaurantId)
        })}${qs}`).then((response: RestaurantType) => {
            setRestaurant(response)
            setMenuSummaries(response.menu_summaries ?? [])
            setReviewCount(response.review_count ?? 0)
        }).catch((error) => {
            setLoadError(error instanceof ApiError && error.status === 404
                ? "음식점을 찾을 수 없어요. 삭제되었거나 다른 계정의 음식점이에요."
                : errorMessage(error, "음식점 정보를 불러오지 못했어요."))
        })
    }, [restaurantId, selectedBranch])

    useEffect(() => {
        fetchRestaurant()
    }, [fetchRestaurant])

    useEffect(() => {
        const preload = () => void loadReviewSheet()
        if ("requestIdleCallback" in window) {
            const handle = window.requestIdleCallback(preload, {timeout: 2000})
            return () => window.cancelIdleCallback(handle)
        }
        const timer = setTimeout(preload, 500)
        return () => clearTimeout(timer)
    }, [])

    // 리뷰 목록 조회 (menu 필터 / 페이지)
    const fetchReviews = useCallback((menu: string | null, page: number, append: boolean,
                                      branch: number | "none" | null = selectedBranch) => {
        const reviewList = RESTAURANT_REVIEW_API.list
        setIsReviewLoading(true)

        const params = new URLSearchParams()
        if (menu != null) params.set("menu", menu)
        if (branch !== null) params.set("branch", String(branch))
        if (page && page > 1) params.set("page", String(page))
        const qs = params.toString()

        apiRequest[reviewList.method]<{ count: number; next: string | null; results: RestaurantReviewType[] }>(
            `${reviewList.endpoint({restaurant: Number(restaurantId)})}${qs ? `?${qs}` : ""}`
        ).then((res) => {
            setReviews((prev) => append ? [...prev, ...res.results] : res.results.sort((a, b) =>
                b.ordered_at.localeCompare(a.ordered_at))
            )
            setReviewCount(res.count)
            setHasMoreReviews(Boolean(res.next))
            setReviewPage(page)
        }).catch((error) => {
            toastError(error, "리뷰를 불러오지 못했어요.")
        }).finally(() => setIsReviewLoading(false))
    }, [restaurantId, selectedBranch])

    // 지점 칩을 누르면 요약(fetchRestaurant가 selectedBranch에 따라 다시 읽음)과 리뷰 목록을 그 지점 기준으로
    const chooseBranch = (branch: number | "none" | null) => {
        setSelectedBranch(branch)
        if (activeTab === "all") fetchReviews(menuFilter, 1, false, branch)
    }

    const createBranch = (name: string) => {
        const add = BRANCH_API.add
        return apiRequest[add.method]<{ id: number; name: string }>(add.endpoint({restaurant: Number(restaurantId)}), {
            body: JSON.stringify({name}),
        }).then((branch) => {
            fetchRestaurant()
            toast.success(`'${branch.name}' 지점을 추가했어요.`)
            return branch
        }).catch((error) => {
            toastError(error, "지점을 추가하지 못했어요.")
            throw error
        })
    }

    // 전체 리뷰 탭으로 들어가거나 필터가 바뀌면 1페이지부터 다시 요청한다.
    // effect로 하면 렌더 → effect → setState가 연쇄되므로 탭/필터를 바꾸는 이벤트에서 바로 부른다.
    const showReviews = (menu: string | null) => {
        setMenuFilter(menu)
        setActiveTab("all")
        fetchReviews(menu, 1, false)
    }

    const openMenuReviews = (menu: string) => showReviews(menu)

    // 현재 값으로 폼을 채운 수정 시트를 연다
    const editRestaurant = () => {
        setEditSeq((prev) => prev + 1)
        setIsEditingRestaurant(true)
    }

    const deleteRestaurant = () => {
        const deleteRestaurantAPI = RESTAURANT_API.delete
        apiRequest[deleteRestaurantAPI.method](deleteRestaurantAPI.endpoint({restaurant: Number(restaurantId)}))
            .then(() => {
                toast.success("음식점이 삭제되었습니다.")
                router.replace("/restaurant")
            })
            .catch((error) => toastError(error, "삭제에 실패했어요."))
    }

    const openSheet = (review: RestaurantReviewType | null, initial: Partial<ReviewDraft> = {}) => {
        setSheet((prev) => ({
            review,
            initial: {ordered_at: today(), branch: null, menu: "", point: 1, content: "", ...initial},
            seq: (prev?.seq ?? 0) + 1,
        }))
        setIsSheetOpen(true)
    }

    // 새 기록. "또 먹었어요"는 그 메뉴와 지난번 만족도·지점을 채워서 연다.
    // 지점을 골라 보고 있는 중이면 그 지점이 먼저다.
    const startRecording = (summary?: MenuSummaryType) => {
        const branch = typeof selectedBranch === "number" ? selectedBranch : summary?.last_branch ?? null
        openSheet(null, summary
            ? {menu: summary.menu, point: summary.last_point as SentimentKey, branch}
            : {branch})
    }

    const startEditingReview = (review: RestaurantReviewType) => {
        openSheet(review, {
            ordered_at: review.ordered_at,
            menu: review.menu ?? "",
            point: review.point as SentimentKey,
            content: review.content ?? "",
            branch: review.branch ?? null,
        })
    }

    const submitReview = (draft: ReviewDraft) => {
        const editing = sheet?.review
        const request = editing
            ? apiRequest[RESTAURANT_REVIEW_API.update.method]<RestaurantReviewType>(RESTAURANT_REVIEW_API.update.endpoint({
                restaurant: Number(restaurantId),
                review: editing.id,
            }), {body: JSON.stringify(draft)})
            : apiRequest[RESTAURANT_REVIEW_API.add.method]<RestaurantReviewType>(RESTAURANT_REVIEW_API.add.endpoint({
                restaurant: Number(restaurantId)
            }), {body: JSON.stringify(draft)})

        return request.then((saved) => {
            setIsSheetOpen(false)
            if (editing) setReviews((prev) => prev.map((review) => review.id === saved.id ? saved : review))
            // 요약/카운트가 서버에서 재계산되므로 상세를 다시 불러온다
            fetchRestaurant()
            if (!editing && activeTab === "all") fetchReviews(menuFilter, 1, false)
            toast.success(editing ? "리뷰를 고쳤어요." : "기록했어요.")
        }).catch((error) => {
            toastError(error, editing ? "리뷰를 고치지 못했어요." : "기록에 실패했어요. 잠시 후 다시 시도해주세요.")
        })
    }

    // 확인은 리뷰 메뉴 시트 안의 확인 단계가 맡는다
    const deleteReview = (reviewId: number) => {
        const reviewDelete = RESTAURANT_REVIEW_API.delete
        apiRequest[reviewDelete.method](reviewDelete.endpoint({
            restaurant: Number(restaurantId),
            review: reviewId
        })).then(() => {
            setReviews((prev) => prev.filter((review) => review.id !== reviewId))
            setReviewCount((prev) => Math.max(prev - 1, 0))
            // 메뉴 요약/평균이 서버에서 재계산되므로 상세를 다시 불러온다
            fetchRestaurant()
            toast.success("리뷰를 삭제했어요.")
        }).catch((error) => {
            toastError(error, "삭제에 실패했어요. 잠시 후 다시 시도해주세요.")
        })
    }

    if (!restaurantId) return <NotFound/>
    if (loadError) return (
        <div className="flex flex-col items-center justify-center gap-4 h-full px-6 text-center">
            <p className="text-[14px] font-semibold text-ink3 leading-relaxed">{loadError}</p>
            <button
                onClick={() => router.replace("/restaurant")}
                className="text-[13.5px] font-bold text-white bg-strong rounded-xl px-5 py-3 cursor-pointer sm:hover:bg-strong-hover transition-colors">
                음식점 목록으로
            </button>
        </div>
    )
    if (!restaurant) return <LoadingPage/>

    // 상세의 리뷰 수는 지점 거르기와 상관없는 전체 수다
    const noBranchReviewCount = restaurant.review_count
        - restaurant.branches.reduce((sum, branch) => sum + branch.review_count, 0)

    return (
        <Suspense fallback={<LoadingPage/>}>
            <div className="min-h-[100%] flex flex-col">

                <div className="shrink-0 flex items-center h-[60px] px-3">
                    <button aria-label="뒤로" className={BACK_BUTTON} onClick={() => router.back()}>
                        <BackIcon/>
                    </button>
                    <div
                        className="flex items-center gap-1 h-11 px-2 text-[13.5px] text-ink3 font-semibold cursor-pointer sm:hover:text-ink transition-colors"
                        onClick={() => router.replace("/restaurant")}
                    >
                        <FiArrowUpLeft size={14}/>
                        목록으로
                    </div>
                    <div className="ml-auto w-11 h-11 flex items-center justify-center">
                        <ActionDrawer
                            triggerLabel="음식점 메뉴 열기"
                            items={[{
                                label: "음식점 수정",
                                onClick: () => editRestaurant(),
                            }, {
                                label: "골목에 담기",
                                onClick: () => setIsGuideSheetOpen(true),
                            }, {
                                label: "음식점 삭제",
                                danger: true,
                                onClick: () => deleteRestaurant(),
                                confirm: {
                                    title: `'${restaurant.name}'을(를) 삭제할까요?`,
                                    description: `리뷰 ${restaurant.review_count}개도 함께 사라지고 되돌릴 수 없어요.`,
                                    confirmLabel: "삭제",
                                },
                            }]}
                        />
                    </div>
                </div>

                {/* ---- 음식점 정보 ---- */}
                <div className="shrink-0 px-5 pt-1 pb-[18px]">
                    <div className="flex items-center gap-2">
                        <h1 className="min-w-0 text-[26px] leading-tight font-extrabold text-ink tracking-tight">
                            {restaurant.name}
                        </h1>
                        {restaurant.review_avg !== null && getReviewTextBox(restaurant.review_avg)}
                    </div>
                    <div className="text-[14px] text-ink3 font-semibold mt-1.5">
                        {categoryLabel(restaurant.categories)}
                    </div>
                    {/* 설명은 쓴 경우에만 보여준다 (비어 있으면 "소개 없음" 칸이 자리만 차지했다) */}
                    {restaurant.description && (
                        // 두 줄까지 보여주고 넘치면 "더보기". 수정하면 내용이 바뀌므로 key로 다시 재게 한다
                        <div className="mt-1.5">
                            <ReviewContent key={restaurant.description} content={restaurant.description}
                                           className="text-[14.5px] text-ink2 leading-relaxed"/>
                        </div>
                    )}
                    {restaurant.address && (
                        <p className="mt-1.5 text-[13.5px] text-ink3 leading-relaxed">{restaurant.address}</p>
                    )}
                    <dl className="grid grid-cols-3 mt-3.5 rounded-[18px] bg-surface py-3.5 text-center divide-x divide-line">
                        <div>
                            <dt className="text-[12.5px] font-semibold text-ink3">방문</dt>
                            <dd className="text-[17px] font-bold text-ink tabular-nums mt-0.5">{restaurant.ordered_count}회</dd>
                        </div>
                        <div>
                            <dt className="text-[12.5px] font-semibold text-ink3">리뷰</dt>
                            <dd className="text-[17px] font-bold text-ink tabular-nums mt-0.5">{restaurant.review_count}개</dd>
                        </div>
                        <div>
                            <dt className="text-[12.5px] font-semibold text-ink3">최근 방문</dt>
                            <dd className="text-[17px] font-bold text-ink tabular-nums mt-0.5">
                                {restaurant.latest_ordered_at ? restaurant.latest_ordered_at.slice(5).replace("-", ".") : "-"}
                            </dd>
                        </div>
                    </dl>
                </div>

                <div className="flex-1 rounded-t-3xl bg-surface pt-1 pb-24">
                {/* ---- 탭: 지점 칩(동그란 버튼)과 헷갈리지 않게 밑줄 탭으로 ---- */}
                <div role="tablist" aria-label="보기" className="flex mx-5 mb-3.5 border-b border-line">
                    {([["menu", "메뉴별 보기"], ["all", "리뷰 보기"]] as const).map(([tab, label]) => {
                        const active = activeTab === tab
                        return (
                            <button key={tab} role="tab" aria-selected={active}
                                    onClick={() => {
                                        if (tab === "all") return showReviews(null)
                                        setActiveTab("menu")
                                        setMenuFilter(null)
                                    }}
                                    className={`flex-1 -mb-px h-[50px] text-[15px] border-b-2 cursor-pointer transition-colors ${
                                        active ? "text-ink font-bold border-ink" : "text-ink3 font-semibold border-transparent sm:hover:text-ink"
                                    }`}>
                                {label}
                            </button>
                        )
                    })}
                </div>

                {/* ---- 지점 거르기 (지점이 있을 때만) ---- */}
                {restaurant.branches.length > 0 && (
                    <div role="radiogroup" aria-label="지점"
                         className="flex gap-1.5 overflow-x-auto px-5 mb-3 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
                        {[{id: null as number | "none" | null, label: "모든 지점"},
                            ...restaurant.branches.map((b) => ({id: b.id as number | "none" | null, label: b.name})),
                            // 지점 없이 남긴 리뷰가 없으면 고를 게 없으니 숨긴다 (보고 있는 중이면 남겨 둔다)
                            ...(noBranchReviewCount > 0 || selectedBranch === "none"
                                ? [{id: "none" as const, label: "지점 없음"}] : [])].map((option) => {
                            const active = selectedBranch === option.id
                            return (
                                <button key={String(option.id)} role="radio" aria-checked={active}
                                        onClick={() => chooseBranch(option.id)}
                                        className={`shrink-0 whitespace-nowrap h-9 px-3.5 rounded-full text-[13.5px] cursor-pointer transition-colors ${
                                            active ? "bg-strong text-white font-bold"
                                                : "bg-fill text-ink2 font-semibold"
                                        }`}>
                                    {option.label}
                                </button>
                            )
                        })}
                    </div>
                )}

                {/* ---- 필터 표시 ---- */}
                {activeTab === "all" && menuFilter && (
                    <div className="px-5 mb-2.5">
                        <button
                            onClick={() => showReviews(null)}
                            className="inline-flex items-center gap-2 bg-fill text-ink text-[13px] font-bold h-9 px-3.5 rounded-full cursor-pointer"
                        >
                            {menuFilter != "" ? menuFilter : "메뉴 미기재"}
                            <span className="text-[11px] opacity-70">✕</span>
                        </button>
                    </div>
                )}

                {/* ---- 리스트 ---- */}
                <div className="mx-5 mb-10">
                    {activeTab === "menu" ? (
                        menuSummaries.length === 0 ? (
                            <p className="text-[13px] text-ink3 text-center py-8">아직 기록된 메뉴가 없어요.</p>
                        ) : (
                            menuSummaries.map((summary: MenuSummaryType, index) => {
                                const {menu, review_count, review_avg} = summary
                                const reviewTextBox = getReviewTextBox(review_avg)

                                return (
                                    <div key={index}
                                         className="flex items-center gap-2 border-b border-line last:border-0">
                                        <button
                                            onClick={() => openMenuReviews(menu)}
                                            className="flex-1 min-w-0 flex items-center gap-3 py-3.5 cursor-pointer text-left"
                                        >
                                            <div
                                                className="flex-1 min-w-0 text-[16px] font-bold text-ink truncate">{menu || "메뉴 미기재"}
                                            </div>
                                            <div>{reviewTextBox}</div>
                                            <div
                                                className="text-[13px] text-ink3 font-semibold shrink-0">리뷰 {review_count}</div>
                                            <FaChevronRight size={11} className="text-ink4 shrink-0"/>
                                        </button>
                                        {/* "또 먹었어요" 글자 버튼은 길어서 메뉴 이름이 잘렸다. 아이콘만 둔다 */}
                                        {menu && (
                                            <button
                                                onClick={() => startRecording(summary)}
                                                aria-label={`${menu} 또 먹었어요`}
                                                title="또 먹었어요"
                                                className="shrink-0 w-11 h-11 flex items-center justify-center text-ink bg-fill rounded-2xl cursor-pointer sm:hover:bg-fill-hover transition-colors"
                                            >
                                                <LuPlus size={19} strokeWidth={2.6}/>
                                            </button>
                                        )}
                                    </div>
                                )
                            })
                        )
                    ) : (
                        <>
                            {isReviewLoading && reviews.length === 0 ? (
                                <p className="text-[13px] text-ink3 text-center py-8">불러오는 중...</p>
                            ) : reviews.length === 0 ? (
                                <p className="text-[13px] text-ink3 text-center py-8">아직 리뷰가 없어요.</p>
                            ) : (
                                reviews.map((review) => {
                                    const {icon: Icon, text, bg} = SENTIMENTS[review.point as SentimentKey]
                                    return (
                                        <div key={review.id}
                                             className="flex gap-2.5 py-3.5 border-b border-line last:border-0">
                                            <div
                                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                                                <Icon size={22} className={text}/>
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <div className="text-[15px] font-bold text-ink truncate">
                                                        {review.menu?.trim() || "메뉴 미기재"}
                                                    </div>
                                                    {review.is_mine === false && review.author ? (
                                                        <span className="shrink-0 text-[11.5px] font-semibold text-ink3 bg-fill rounded-full px-2 py-0.5">
                                                            {review.author}
                                                        </span>
                                                    ) : null}
                                                </div>
                                                {/* 사진만 남긴 리뷰는 "내용 없음"을 띄우지 않는다 */}
                                                {(review.content || !review.photos?.length) && (
                                                    <ReviewContent content={review.content || "내용 없음"}/>
                                                )}
                                                {review.photos && <ReviewPhotoStrip photos={review.photos}/>}
                                            </div>
                                            <div
                                                className="my-auto text-[12.5px] text-ink3 font-semibold ml-auto shrink-0 text-right">
                                                {review.ordered_at}
                                                {review.branch_name && <div className="text-ink3">{review.branch_name}</div>}
                                            </div>
                                            {/* 같이 쓰는 장소에서 남의 리뷰는 고치거나 지울 수 없다 */}
                                            {review.is_mine === false ? <span aria-hidden className="w-4 shrink-0"/> : <ActionDrawer
                                                trigger={
                                                    <button
                                                        aria-label="리뷰 메뉴 열기"
                                                        className="my-auto text-ink3 shrink-0 self-start cursor-pointer p-3 -m-3">
                                                        <LuEllipsisVertical size={16}/>
                                                    </button>
                                                }
                                                items={[{
                                                    label: "리뷰 수정",
                                                    onClick: () => startEditingReview(review),
                                                }, {
                                                    label: "리뷰 삭제",
                                                    danger: true,
                                                    onClick: () => deleteReview(review.id),
                                                    confirm: {
                                                        title: "이 리뷰를 삭제할까요?",
                                                        description: `${review.ordered_at} · ${review.menu?.trim() || "메뉴 미기재"}`,
                                                        confirmLabel: "삭제",
                                                    },
                                                }]}
                                            />}
                                        </div>
                                    )
                                })
                            )}

                            {hasMoreReviews && (
                                <button
                                    onClick={() => fetchReviews(menuFilter, reviewPage + 1, true)}
                                    disabled={isReviewLoading}
                                    className="w-full py-3.5 text-[12.5px] font-bold text-ink border-t border-line cursor-pointer disabled:opacity-50"
                                >
                                    {isReviewLoading ? "불러오는 중..." : "더 보기"}
                                </button>
                            )}
                        </>
                    )}
                </div>

                </div>

                {/* ---- 리뷰 쓰기·고치기 시트 ---- */}
                {sheet && (
                    <ReviewSheet
                        key={sheet.seq}
                        open={isSheetOpen}
                        onOpenChange={setIsSheetOpen}
                        title={sheet.review ? "리뷰 수정" : sheet.initial.menu ? `${sheet.initial.menu} 또 먹었어요` : "먹은 메뉴 기록"}
                        submitLabel={sheet.review ? "수정하기" : "기록하기"}
                        initial={sheet.initial}
                        initialPhotos={sheet.review?.photos ?? []}
                        menus={restaurant.menus}
                        branches={restaurant.branches}
                        onCreateBranch={createBranch}
                        onSubmit={submitReview}
                    />
                )}

                {/* ---- 화면 아래 고정 기록 버튼 ---- */}
                <div className="fixed bottom-0 left-0 right-0 z-30 mx-auto w-full max-w-[560px] bg-surface/95 backdrop-blur border-t border-line px-5 pt-3 pb-[calc(var(--safe-bottom)+12px)]">
                    <button
                        onClick={() => startRecording()}
                        className="w-full flex items-center justify-center gap-2 h-14 rounded-[18px] bg-accent text-on-accent font-bold text-[16px] cursor-pointer sm:hover:bg-accent-hover transition-colors"
                    >
                        <LuPencilLine size={17}/>
                        먹은 메뉴 기록하기
                    </button>
                </div>

                <AddToGuideSheet open={isGuideSheetOpen} onOpenChange={setIsGuideSheetOpen} restaurant={restaurant}/>

                {/* ---- 음식점 수정 ---- */}
                <RestaurantEditSheet
                    key={editSeq}
                    open={isEditingRestaurant}
                    onOpenChange={setIsEditingRestaurant}
                    restaurant={restaurant}
                    onChanged={(change) => {
                        // 지운 지점으로 거르고 있었다면 전체로 돌린다
                        if (change === "branches") setSelectedBranch(null)
                        fetchRestaurant()
                    }}
                />
            </div>
        </Suspense>
    )
}