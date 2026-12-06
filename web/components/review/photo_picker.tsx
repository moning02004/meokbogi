"use client"

import {useCallback, useEffect, useRef, useState} from "react"
import {LuCamera, LuRotateCw, LuX} from "react-icons/lu"
import toast from "react-hot-toast"
import {errorMessage} from "@/lib/api"
import {deleteReviewPhoto, mediaUrl, shrinkPhoto, uploadReviewPhoto} from "@/lib/photo"
import {ReviewPhotoType} from "@/types/restaurant"

// 서버(apps/restaurant/photos.py MAX_PHOTOS_PER_REVIEW)와 같은 값
export const MAX_PHOTOS = 6
// 한꺼번에 올리는 개수. 여러 장을 동시에 올리면 하나하나가 다 늦어져서 둘씩 올린다.
const PARALLEL = 2

interface PhotoItem {
    key: string
    status: "preparing" | "uploading" | "done" | "error"
    // 화면에 보일 미리보기 주소. 새로 고른 사진은 줄인 사진의 blob 주소, 저장된 사진은 작은 사진 주소.
    preview?: string
    photo?: ReviewPhotoType
    // 이번에 새로 올린 사진인가 (빼면 서버에서도 바로 지운다). 저장된 사진은 리뷰를 저장할 때 지워진다.
    fresh: boolean
    file?: File
    error?: string
}

const fromSaved = (photo: ReviewPhotoType): PhotoItem => ({
    key: `saved-${photo.id}`, status: "done", preview: mediaUrl(photo.thumbnail), photo, fresh: false,
})

let keySeq = 0

// 정해진 개수만큼만 동시에 돌리는 작업 줄. 저장 버튼이 "남은 작업이 다 끝날 때"를 기다릴 수 있다.
class TaskQueue {
    private waiting: { key: string; job: () => Promise<void> }[] = []
    private running = 0
    private pending = new Map<string, { promise: Promise<void>; resolve: () => void }>()

    constructor(private limit: number) {
    }

    add(key: string, job: () => Promise<void>) {
        let resolve: () => void = () => undefined
        const promise = new Promise<void>((done) => {
            resolve = done
        })
        this.pending.set(key, {promise, resolve})
        this.waiting.push({key, job})
        this.pump()
    }

    // 아직 시작하지 않은 작업을 줄에서 뺀다 (이미 돌고 있으면 끝까지 간다)
    cancel(key: string) {
        if (!this.waiting.some((task) => task.key === key)) return
        this.waiting = this.waiting.filter((task) => task.key !== key)
        this.finish(key)
    }

    async idle() {
        while (this.pending.size > 0) await Promise.all([...this.pending.values()].map((task) => task.promise))
    }

    private finish(key: string) {
        this.pending.get(key)?.resolve()
        this.pending.delete(key)
    }

    private pump() {
        while (this.running < this.limit && this.waiting.length > 0) {
            const {key, job} = this.waiting.shift()!
            this.running += 1
            void job().finally(() => {
                this.running -= 1
                this.finish(key)
                this.pump()
            })
        }
    }
}

// 사진 고르기·올리기 상태. 고르는 즉시 기기에서 줄여(워커) 뒤에서 올려 두므로 저장 버튼을 누를 때 기다리지 않는다.
export function usePhotoUploads(initial: ReviewPhotoType[]) {
    const [items, setItemsState] = useState<PhotoItem[]>(() => initial.map(fromSaved))
    const itemsRef = useRef(items)
    const [tasks] = useState(() => new TaskQueue(PARALLEL))
    const blobUrls = useRef(new Set<string>())

    const setItems = useCallback((update: (prev: PhotoItem[]) => PhotoItem[]) => {
        itemsRef.current = update(itemsRef.current)
        setItemsState(itemsRef.current)
    }, [])

    const patch = useCallback((key: string, change: Partial<PhotoItem>) =>
        setItems((prev) => prev.map((item) => item.key === key ? {...item, ...change} : item)), [setItems])

    // 줄이기 → 올리기
    const run = useCallback(async (key: string) => {
        const item = itemsRef.current.find((candidate) => candidate.key === key)
        if (!item?.file) return
        try {
            patch(key, {status: "preparing", error: undefined})
            const blob = await shrinkPhoto(item.file)
            if (!itemsRef.current.some((candidate) => candidate.key === key)) return
            if (!item.preview) {
                const url = URL.createObjectURL(blob)
                blobUrls.current.add(url)
                patch(key, {preview: url})
            }
            patch(key, {status: "uploading"})
            const photo = await uploadReviewPhoto(blob, item.file.name.replace(/\.[^.]+$/, "") + ".jpg")
            if (!itemsRef.current.some((candidate) => candidate.key === key)) {
                // 올리는 사이에 뺐으면 서버에서도 지운다
                void deleteReviewPhoto(photo.id).catch(() => null)
                return
            }
            patch(key, {status: "done", photo, file: undefined})
        } catch (error) {
            patch(key, {status: "error", error: errorMessage(error, "사진을 올리지 못했어요.")})
        }
    }, [patch])

    const enqueue = useCallback((key: string) => tasks.add(key, () => run(key)), [tasks, run])

    const add = useCallback((files: FileList | File[]) => {
        const room = MAX_PHOTOS - itemsRef.current.length
        const picked = Array.from(files).filter((file) => file.type.startsWith("image/") || file.type === "")
        if (picked.length > room) toast.error(`사진은 ${MAX_PHOTOS}장까지 붙일 수 있어요.`)
        const accepted = picked.slice(0, Math.max(room, 0))
        if (accepted.length === 0) return
        const added = accepted.map((file): PhotoItem => ({key: `new-${++keySeq}`, status: "preparing", fresh: true, file}))
        setItems((prev) => [...prev, ...added])
        added.forEach((item) => enqueue(item.key))
    }, [enqueue, setItems])

    const remove = useCallback((key: string) => {
        const item = itemsRef.current.find((candidate) => candidate.key === key)
        if (!item) return
        setItems((prev) => prev.filter((candidate) => candidate.key !== key))
        tasks.cancel(key)
        if (item.fresh && item.photo) void deleteReviewPhoto(item.photo.id).catch(() => null)
        if (item.preview && blobUrls.current.has(item.preview)) {
            URL.revokeObjectURL(item.preview)
            blobUrls.current.delete(item.preview)
        }
    }, [setItems, tasks])

    const retry = useCallback((key: string) => enqueue(key), [enqueue])

    // 저장하기 전에 부른다. 올리는 중인 사진을 기다렸다가 붙일 사진 id를 순서대로 돌려준다.
    // 올리지 못한 사진이 있으면 null.
    const settle = useCallback(async (): Promise<number[] | null> => {
        await tasks.idle()
        const current = itemsRef.current
        if (current.some((item) => item.status !== "done")) return null
        return current.map((item) => item.photo!.id)
    }, [tasks])

    useEffect(() => {
        const urls = blobUrls.current
        return () => urls.forEach((url) => URL.revokeObjectURL(url))
    }, [])

    const isBusy = items.some((item) => item.status === "preparing" || item.status === "uploading")
    return {items, add, remove, retry, settle, isBusy}
}

type PhotoUploads = ReturnType<typeof usePhotoUploads>

// 리뷰 시트의 사진 줄. 가로로 넘기는 작은 칸들과 맨 앞의 "사진 추가" 칸.
export function PhotoPicker({uploads}: { uploads: PhotoUploads }) {
    const inputRef = useRef<HTMLInputElement>(null)
    const {items, add, remove, retry} = uploads
    const canAdd = items.length < MAX_PHOTOS

    return (
        <div>
            <div className="text-[13px] font-semibold text-ink3 mb-2">
                사진 <span className="font-medium text-ink3">(선택 · {items.length}/{MAX_PHOTOS})</span>
            </div>
            <div className="flex gap-2 overflow-x-auto -mx-5 px-5 pb-1 [scrollbar-width:none]">
                {canAdd && (
                    <button type="button" onClick={() => inputRef.current?.click()}
                            aria-label="사진 추가"
                            className="shrink-0 w-[72px] h-[72px] rounded-[14px] bg-fill border border-dashed border-line-strong flex flex-col items-center justify-center gap-1 text-ink3 cursor-pointer">
                        <LuCamera size={20}/>
                        <span className="text-[11px] font-bold">추가</span>
                    </button>
                )}
                {items.map((item) => (
                    <div key={item.key} className="relative shrink-0 w-[72px] h-[72px] rounded-[14px] overflow-hidden bg-fill">
                        {item.preview && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={item.preview} alt="" decoding="async" draggable={false}
                                 className="w-full h-full object-cover"/>
                        )}
                        {(item.status === "preparing" || item.status === "uploading") && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30" aria-label="사진 올리는 중">
                                <span className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin"/>
                            </div>
                        )}
                        {item.status === "error" && (
                            <button type="button" onClick={() => {
                                if (item.error) toast.error(item.error)
                                retry(item.key)
                            }}
                                    aria-label="사진 다시 올리기"
                                    className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/55 text-white cursor-pointer">
                                <LuRotateCw size={18}/>
                                <span className="text-[10.5px] font-bold">다시 시도</span>
                            </button>
                        )}
                        <button type="button" onClick={() => remove(item.key)} aria-label="사진 빼기"
                                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer">
                            <LuX size={14}/>
                        </button>
                    </div>
                ))}
            </div>
            <input ref={inputRef} type="file" accept="image/*" multiple hidden
                   onChange={(event) => {
                       if (event.target.files) add(event.target.files)
                       // 같은 사진을 뺐다가 다시 고를 수 있게 비운다
                       event.target.value = ""
                   }}/>
        </div>
    )
}
