import {apiRequest} from "@/lib/api"
import {API_HOST} from "@/constants/api"
import {REVIEW_PHOTO_API} from "@/constants/routeUrl"
import {resizeToJpeg} from "@/lib/photo_resize"
import {ReviewPhotoType} from "@/types/restaurant"

// 서버는 사진 주소를 "/media/…" 처럼 API 기준 경로로 준다. 절대 주소(외부 저장소)면 그대로 쓴다.
export const mediaUrl = (path: string) => path.startsWith("/") ? `${API_HOST ?? ""}${path}` : path

// 이보다 작은 JPEG·WEBP는 줄이지 않고 그대로 올린다 (이미 작게 저장된 사진, 메신저로 받은 사진)
const SMALL_ENOUGH = 400 * 1024

let worker: Worker | null | undefined
let seq = 0
const waiting = new Map<number, { resolve: (blob: Blob) => void; reject: (error: unknown) => void }>()

function getWorker(): Worker | null {
    if (worker !== undefined) return worker
    try {
        if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") throw new Error("unsupported")
        worker = new Worker(new URL("./photo.worker.ts", import.meta.url), {type: "module"})
        worker.onmessage = (event: MessageEvent<{ id: number; blob?: Blob; error?: boolean }>) => {
            const job = waiting.get(event.data.id)
            waiting.delete(event.data.id)
            if (!job) return
            if (event.data.blob) job.resolve(event.data.blob)
            else job.reject(new Error("resize"))
        }
    } catch {
        worker = null
    }
    return worker
}

function resizeInWorker(file: Blob): Promise<Blob> {
    const target = getWorker()
    if (!target) return Promise.reject(new Error("no worker"))
    const id = ++seq
    return new Promise((resolve, reject) => {
        waiting.set(id, {resolve, reject})
        target.postMessage({id, file})
    })
}

// 올리기 전에 사진을 줄인다. 워커 → 화면 스레드 → 원본 순으로 시도한다.
// (안드로이드 크롬처럼 HEIC를 못 여는 브라우저면 원본을 올리고, 서버가 읽지 못하면 그 안내를 보여준다)
export async function shrinkPhoto(file: File): Promise<Blob> {
    if (file.size <= SMALL_ENOUGH && (file.type === "image/jpeg" || file.type === "image/webp")) return file
    try {
        return await resizeInWorker(file)
    } catch {
        try {
            return await resizeToJpeg(file)
        } catch {
            return file
        }
    }
}

export async function uploadReviewPhoto(blob: Blob, name = "photo.jpg"): Promise<ReviewPhotoType> {
    const form = new FormData()
    form.append("file", blob, name)
    const upload = REVIEW_PHOTO_API.upload
    return apiRequest[upload.method]<ReviewPhotoType>(upload.endpoint, {body: form}, {isMime: true})
}

export function deleteReviewPhoto(id: number) {
    const remove = REVIEW_PHOTO_API.delete
    return apiRequest[remove.method](remove.endpoint({photo: id}))
}
