"use client"

// 장소를 같이 쓰는 사람 (내정보 › 장소 관리 › 장소). 만든 사람은 아이디로 넣고 뺄 수 있고, 구성원은 보기와 나가기만.
// 구성원도 그 장소의 음식점·리뷰·사진을 같이 쓴다 (남의 리뷰는 못 고침). 카테고리는 만든 사람 것을 같이 쓴다.
import {useEffect, useState} from "react"
import toast from "react-hot-toast"
import {LuX} from "react-icons/lu"

import {ZONE_API} from "@/constants/routeUrl"
import {apiRequest, errorMessage, toastError} from "@/lib/api"
import {ZoneMemberType, ZoneType} from "@/types/zone"

interface ZoneMembersProps {
    zone: ZoneType
    isOwner: boolean
    // 구성원 수가 바뀌면 (장소 목록의 'N명과 함께'를 다시 읽게)
    onChanged: () => void
}

export function ZoneMembers({zone, isOwner, onChanged}: ZoneMembersProps) {
    const [members, setMembers] = useState<ZoneMemberType[] | null>(null)
    const [username, setUsername] = useState("")
    const [isAdding, setIsAdding] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const list = ZONE_API.members
        apiRequest[list.method]<ZoneMemberType[]>(list.endpoint({zone: zone.id}))
            .then(setMembers)
            .catch(() => setMembers([]))
    }, [zone.id])

    const add = () => {
        const name = username.trim()
        if (!name || isAdding) return
        setIsAdding(true)
        setError(null)
        const addMember = ZONE_API.addMember
        apiRequest[addMember.method]<ZoneMemberType[]>(addMember.endpoint({zone: zone.id}), {
            body: JSON.stringify({username: name}),
        }).then((rows) => {
            setMembers(rows)
            setUsername("")
            const added = rows[rows.length - 1]
            toast.success(`${added?.name ?? name}님과 '${zone.name}'을(를) 같이 써요.`)
            onChanged()
        }).catch((err) => {
            setError(errorMessage(err, "구성원을 추가하지 못했어요."))
        }).finally(() => setIsAdding(false))
    }

    const remove = (member: ZoneMemberType) => {
        const removeMember = ZONE_API.removeMember
        apiRequest[removeMember.method](removeMember.endpoint({zone: zone.id, user: member.id}))
            .then(() => {
                setMembers((rows) => rows?.filter((row) => row.id !== member.id) ?? rows)
                toast.success(`${member.name}님을 뺐어요.`)
                onChanged()
            })
            .catch((err) => toastError(err, "구성원을 빼지 못했어요."))
    }

    return (
        <section>
            <div className="text-[13px] font-semibold text-ink3 mb-2 px-1">같이 쓰는 사람</div>
            <ul aria-label="같이 쓰는 사람" className="flex flex-col rounded-xl bg-fill divide-y divide-line">
                {members === null ? (
                    <li className="px-3.5 py-3"><div className="h-[16px] w-24 rounded bg-surface animate-pulse"/></li>
                ) : members.map((member) => (
                    <li key={member.id} className="flex items-center gap-2 px-3.5 py-2.5">
                        <span className="flex-1 min-w-0">
                            <span className="block text-[13.5px] font-bold text-ink truncate">
                                {member.name}{member.is_me ? " (나)" : ""}
                            </span>
                            <span className="block text-[11.5px] text-ink3 truncate">
                                {member.username} · {member.is_owner ? "만든 사람" : "구성원"}
                            </span>
                        </span>
                        {isOwner && !member.is_owner ? (
                            <button onClick={() => remove(member)} aria-label={`${member.name} 빼기`}
                                    className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full text-ink3 cursor-pointer sm:hover:bg-surface transition-colors">
                                <LuX size={15}/>
                            </button>
                        ) : null}
                    </li>
                ))}
            </ul>

            {isOwner ? (
                <>
                    <div className="flex gap-2 mt-2.5">
                        <input
                            value={username}
                            onChange={(event) => { setUsername(event.target.value); setError(null) }}
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && !event.nativeEvent.isComposing) add()
                            }}
                            placeholder="같이 쓸 사람의 아이디"
                            aria-label="같이 쓸 사람의 아이디"
                            autoCapitalize="none"
                            autoCorrect="off"
                            maxLength={150}
                            className="flex-1 min-w-0 text-[13.5px] text-ink rounded-xl px-3 py-2.5 bg-fill outline-none focus:ring-2 focus:ring-strong transition-shadow"
                        />
                        <button
                            onClick={add}
                            disabled={!username.trim() || isAdding}
                            className="shrink-0 text-[13px] font-bold text-white bg-strong rounded-lg px-3.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed sm:hover:bg-strong-hover transition-colors"
                        >
                            {isAdding ? "추가 중…" : "추가"}
                        </button>
                    </div>
                    {error ? <p role="alert" className="text-[12px] text-danger-text mt-1.5 px-1">{error}</p> : null}
                    <p className="text-[11.5px] text-ink3 mt-2 px-1 leading-relaxed">
                        구성원도 이 장소의 음식점·리뷰·사진을 같이 쓰고, 카테고리는 내 것을 같이 써요.
                        남의 리뷰는 고칠 수 없어요.
                    </p>
                </>
            ) : null}
        </section>
    )
}
