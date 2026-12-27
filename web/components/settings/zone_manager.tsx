"use client"

import {useCallback, useEffect, useState} from "react"
import {useAppRouter} from "@/components/navigation_progress";
import toast from "react-hot-toast"
import {LuChevronRight, LuPlus} from "react-icons/lu"

import {Modal} from "@/components/ui/modal"
import {ZoneMembers} from "@/components/settings/zone_members"
import {ZONE_API, ZONE_PAGE} from "@/constants/routeUrl"
import {apiRequest, toastError} from "@/lib/api"
import {syncZones} from "@/lib/zone"
import {fetchZoneRestaurants} from "@/lib/restaurant"
import {ZoneType} from "@/types/zone"

// 마이페이지에서는 존 목록만 보여주고, 실제 관리(카테고리 추가·삭제, 존 삭제)는 모달 안에서 한다.
export function ZoneManager() {
    const router = useAppRouter()

    const [zones, setZones] = useState<ZoneType[] | null>(null)
    const [selected, setSelected] = useState<ZoneType | null>(null)
    const [isOpen, setIsOpen] = useState(false)
    // 같은 존을 다시 열었을 때도 모달 안의 목록을 새로 읽도록 여는 횟수를 key에 섞는다
    const [openSeq, setOpenSeq] = useState(0)
    // 모달 안에서 카테고리를 건드렸으면 닫을 때 존 목록(과 전역 상태)을 다시 읽는다
    const [isDirty, setIsDirty] = useState(false)

    // 상단바·카테고리 선택이 지워진 존/카테고리를 계속 들고 있지 않도록 전역 상태도 함께 맞춘다
    const loadZones = useCallback(() => {
        return syncZones().then((rows) => {
            setZones(rows)
            return rows
        })
    }, [])

    useEffect(() => {
        loadZones()
    }, [loadZones])

    const openZone = (zone: ZoneType) => {
        setSelected(zone)
        setOpenSeq((seq) => seq + 1)
        setIsOpen(true)
    }

    const closeModal = () => {
        // selected는 닫히는 애니메이션 동안 내용이 사라지지 않도록 그대로 둔다
        setIsOpen(false)
        if (isDirty) {
            setIsDirty(false)
            loadZones()
        }
    }

    const renameZone = (zone: ZoneType, name: string) => {
        const update = ZONE_API.update
        return apiRequest[update.method]<ZoneType>(update.endpoint({zone: zone.id}), {
            body: JSON.stringify({name})
        }).then((updated) => {
            // 모달 제목과 목록, 상단바가 바로 새 이름을 보여주도록 맞춘다
            setSelected((prev) => prev && prev.id === zone.id ? {...prev, name: updated.name} : prev)
            toast.success("장소 이름을 바꿨어요.")
            return loadZones()
        }).then(() => undefined).catch((error) => {
            toastError(error, "이름을 바꾸지 못했어요.")
        })
    }

    // 같이 쓰던 장소에서 나가기 (내 리뷰는 그 장소에 남는다)
    const leaveZone = (zone: ZoneType, myId: number) => {
        const leave = ZONE_API.removeMember
        return apiRequest[leave.method](leave.endpoint({zone: zone.id, user: myId}))
            .then(() => {
                toast.success(`'${zone.name}'에서 나왔어요.`)
                setIsOpen(false)
                setIsDirty(false)
                return loadZones()
            })
            .then((rows) => {
                if (rows.length === 0) router.replace(ZONE_PAGE.add)
            })
            .catch((error) => toastError(error, "나가지 못했어요. 잠시 후 다시 시도해주세요."))
    }

    const deleteZone = (zone: ZoneType) => {
        const remove = ZONE_API.delete
        return apiRequest[remove.method](remove.endpoint({zone: zone.id}))
            .then(() => {
                toast.success(`'${zone.name}'을(를) 삭제했어요.`)
                setIsOpen(false)
                setIsDirty(false)
                return loadZones()
            })
            .then((rows) => {
                // 존이 하나도 없으면 앱에서 할 수 있는 게 없으므로 바로 생성 화면으로 보낸다
                if (rows.length === 0) router.replace(ZONE_PAGE.add)
            })
            .catch((error) => {
                toastError(error, "존을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.")
            })
    }

    return (
        <>
            {zones === null ? (
                <div className="flex flex-col divide-y divide-line">
                    {[0, 1].map((row) => (
                        <div key={row} className="px-4 py-4">
                            <div className="h-[16px] w-28 rounded bg-fill animate-pulse"/>
                        </div>
                    ))}
                </div>
            ) : (
                <ul className="flex flex-col divide-y divide-line">
                    {zones.map((zone) => (
                        <li key={zone.id}>
                            <button
                                onClick={() => openZone(zone)}
                                className="w-full flex items-center gap-2 px-4 py-3.5 text-left cursor-pointer sm:hover:bg-fill transition-colors"
                            >
                                <span className="flex-1 min-w-0">
                                    <span
                                        className="block text-[14px] font-bold text-ink truncate">{zone.name}</span>
                                    {sharingLabel(zone) ? (
                                        <span className="block text-[12px] text-ink3 truncate">{sharingLabel(zone)}</span>
                                    ) : null}
                                </span>
                                <LuChevronRight size={16} className="shrink-0 text-ink3"/>
                            </button>
                        </li>
                    ))}

                    <li>
                        <button
                            onClick={() => router.push(ZONE_PAGE.add)}
                            className="w-full flex items-center gap-1.5 px-4 py-3.5 text-[13.5px] font-bold text-accent-text cursor-pointer sm:hover:bg-accent-soft transition-colors"
                        >
                            <LuPlus size={15}/>
                            장소 추가
                        </button>
                    </li>
                </ul>
            )}

            <Modal
                fullScreen
                title={selected?.name ?? ""}
                open={isOpen}
                onOpenChange={(open) => {
                    if (!open) closeModal()
                }}
            >
                {selected && (
                    <ZoneDetail
                        key={`${selected.id}:${openSeq}`}
                        zone={selected}
                        onRename={renameZone}
                        onDelete={deleteZone}
                        onLeave={leaveZone}
                        onMembersChanged={() => setIsDirty(true)}
                    />
                )}
            </Modal>
        </>
    )
}

// 목록 아래 작은 글씨: 남이 만든 장소면 누구 것인지, 내 장소를 같이 쓰면 몇 명과
export function sharingLabel(zone: ZoneType): string {
    if (zone.is_owner === false) return `${zone.owner ?? ""}님이 만든 장소 · 같이 써요`
    if (zone.member_count) return `${zone.member_count}명과 같이 써요`
    return ""
}

interface ZoneDetailProps {
    zone: ZoneType
    onRename: (zone: ZoneType, name: string) => Promise<void>
    onDelete: (zone: ZoneType) => Promise<void>
    onLeave: (zone: ZoneType, myId: number) => Promise<void>
    onMembersChanged: () => void
}

function ZoneDetail({zone, onRename, onDelete, onLeave, onMembersChanged}: ZoneDetailProps) {
    // 예전 응답(필드 없음)은 내 장소로 본다
    const isOwner = zone.is_owner !== false
    if (!isOwner) return <SharedZoneDetail zone={zone} onLeave={onLeave}/>
    return <OwnZoneDetail zone={zone} onRename={onRename} onDelete={onDelete} onMembersChanged={onMembersChanged}/>
}

// 남이 만든 장소: 같이 쓰는 사람 보기와 나가기만
function SharedZoneDetail({zone, onLeave}: { zone: ZoneType, onLeave: ZoneDetailProps["onLeave"] }) {
    const [isConfirming, setIsConfirming] = useState(false)
    const [isLeaving, setIsLeaving] = useState(false)
    const [myId, setMyId] = useState<number | null>(null)
    useEffect(() => {
        const list = ZONE_API.members
        apiRequest[list.method]<{ id: number, is_me: boolean }[]>(list.endpoint({zone: zone.id}))
            .then((rows) => setMyId(rows.find((row) => row.is_me)?.id ?? null))
            .catch(() => null)
    }, [zone.id])

    return (
        <div className="flex flex-col gap-5">
            <p className="text-[13px] text-ink3 leading-relaxed px-1">
                {zone.owner}님이 만든 장소예요. 음식점·리뷰·사진을 같이 쓰고, 카테고리는 {zone.owner}님 것을 써요.
            </p>
            <ZoneMembers zone={zone} isOwner={false} onChanged={() => undefined}/>
            <section className="border-t border-line pt-4">
                {isConfirming ? (
                    <div className="rounded-xl border border-accent/40 bg-accent-soft px-3.5 py-3">
                        <p className="text-[13px] font-extrabold text-danger-text mb-1">&lsquo;{zone.name}&rsquo;에서 나갈까요?</p>
                        <p className="text-[12px] text-ink3 leading-relaxed mb-3">
                            내가 남긴 리뷰는 이 장소에 남아요. 다시 들어오려면 {zone.owner}님이 추가해 줘야 해요.
                        </p>
                        <div className="flex gap-2">
                            <button onClick={() => setIsConfirming(false)} disabled={isLeaving}
                                    className="flex-1 text-[13px] font-bold text-ink2 bg-surface border border-line rounded-lg py-2.5 cursor-pointer disabled:opacity-40 sm:hover:bg-fill transition-colors">
                                취소
                            </button>
                            <button
                                onClick={() => {
                                    if (myId === null) return
                                    setIsLeaving(true)
                                    onLeave(zone, myId).finally(() => setIsLeaving(false))
                                }}
                                disabled={isLeaving || myId === null}
                                className="flex-1 text-[13px] font-bold text-white bg-danger rounded-lg py-2.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed sm:hover:bg-danger-hover transition-colors">
                                {isLeaving ? "나가는 중…" : "나가기"}
                            </button>
                        </div>
                    </div>
                ) : (
                    <button onClick={() => setIsConfirming(true)}
                            className="w-full text-[13.5px] font-bold text-danger-text border border-accent/40 rounded-lg py-3 cursor-pointer sm:hover:bg-accent-soft transition-colors">
                        이 장소에서 나가기
                    </button>
                )}
            </section>
        </div>
    )
}

function OwnZoneDetail({zone, onRename, onDelete, onMembersChanged}: Omit<ZoneDetailProps, "onLeave">) {
    const [nameInput, setNameInput] = useState(zone.name)
    const [isRenaming, setIsRenaming] = useState(false)
    const trimmedName = nameInput.trim()
    const canRename = trimmedName !== "" && trimmedName !== zone.name && !isRenaming

    const rename = () => {
        if (!canRename) return
        setIsRenaming(true)
        onRename(zone, trimmedName).finally(() => setIsRenaming(false))
    }
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)

    // 존을 지우면 음식점·리뷰까지 함께 사라지므로, 무엇이 사라지는지 숫자로 보여준다.
    // 음식점에 카테고리가 여러 개 붙을 수 있어 카테고리별 수를 더하면 겹치므로 장소의 음식점 수를 따로 읽는다.
    const [restaurantCount, setRestaurantCount] = useState<number | null>(null)
    useEffect(() => {
        fetchZoneRestaurants(zone.id).then((response) => setRestaurantCount(response.count)).catch(() => null)
    }, [zone.id])

    return (
        <div className="flex flex-col gap-5">
            <section>
                <label htmlFor="zone-name"
                       className="block text-[13px] font-semibold text-ink3 mb-2 px-1">
                    장소 이름
                </label>
                <div className="flex gap-2">
                    <input
                        id="zone-name"
                        value={nameInput}
                        onChange={(event) => setNameInput(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.nativeEvent.isComposing) rename()
                        }}
                        maxLength={100}
                        className="flex-1 min-w-0 text-[13.5px] text-ink rounded-xl px-3 py-2.5 bg-fill outline-none focus:ring-2 focus:ring-strong transition-shadow"
                    />
                    <button
                        onClick={rename}
                        disabled={!canRename}
                        className="shrink-0 text-[13px] font-bold text-white bg-strong rounded-lg px-3.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed sm:hover:bg-strong-hover transition-colors"
                    >
                        {isRenaming ? "저장 중…" : "저장"}
                    </button>
                </div>
            </section>

            <section className="border-t border-line pt-4">
                <ZoneMembers zone={zone} isOwner onChanged={onMembersChanged}/>
            </section>

            <section className="border-t border-line pt-4">
                <div className="text-[13px] font-semibold text-ink3 mb-2 px-1">
                    존 삭제
                </div>

                {isConfirmingDelete ? (
                    <div className="rounded-xl border border-accent/40 bg-accent-soft px-3.5 py-3">
                        <p className="text-[13px] font-extrabold text-danger-text mb-1">
                            &lsquo;{zone.name}&rsquo;을(를) 삭제할까요?
                        </p>
                        <p className="text-[12px] text-ink3 leading-relaxed mb-3">
                            음식점 {restaurantCount ?? "…"}곳과 그동안 남긴 리뷰가 모두 함께 사라져요. 되돌릴 수 없어요.
                            카테고리는 다른 장소에서도 쓰므로 남아요.
                        </p>
                        <div className="flex gap-2">
                            <button
                                onClick={() => setIsConfirmingDelete(false)}
                                disabled={isDeleting}
                                className="flex-1 text-[13px] font-bold text-ink2 bg-surface border border-line rounded-lg py-2.5 cursor-pointer disabled:opacity-40 sm:hover:bg-fill transition-colors"
                            >
                                취소
                            </button>
                            <button
                                onClick={() => {
                                    setIsDeleting(true)
                                    onDelete(zone).finally(() => setIsDeleting(false))
                                }}
                                disabled={isDeleting}
                                className="flex-1 text-[13px] font-bold text-white bg-danger rounded-lg py-2.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed sm:hover:bg-danger-hover transition-colors"
                            >
                                {isDeleting ? "삭제 중…" : "삭제"}
                            </button>
                        </div>
                    </div>
                ) : (
                    <button
                        onClick={() => setIsConfirmingDelete(true)}
                        className="w-full text-[13.5px] font-bold text-danger-text border border-accent/40 rounded-lg py-3 cursor-pointer sm:hover:bg-accent-soft transition-colors"
                    >
                        이 존 삭제하기
                    </button>
                )}
            </section>
        </div>
    )
}
