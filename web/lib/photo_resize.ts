// 사진 줄이기. 화면 스레드와 워커가 같이 쓴다 (DOM에 기대지 않는다).
// 휴대폰 사진(1200만 화소, 3~8MB)을 긴 변 1600px JPEG(보통 200~400KB)로 줄여 올리면
// 올리는 시간이 열 배 넘게 줄고, 서버도 큰 사진을 열지 않아도 된다.

export const MAX_EDGE = 1600
const QUALITY = 0.85

export async function resizeToJpeg(file: Blob): Promise<Blob> {
    // imageOrientation: from-image → 휴대폰이 EXIF로 적어 둔 방향대로 세워서 연다
    const bitmap = await createImageBitmap(file, {imageOrientation: "from-image"})
    try {
        const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
        const width = Math.max(1, Math.round(bitmap.width * scale))
        const height = Math.max(1, Math.round(bitmap.height * scale))
        const canvas = new OffscreenCanvas(width, height)
        const context = canvas.getContext("2d")
        if (!context) throw new Error("canvas")
        // 투명한 PNG가 JPEG에서 검게 나오지 않게 흰 바탕을 깐다
        context.fillStyle = "#fff"
        context.fillRect(0, 0, width, height)
        context.imageSmoothingQuality = "high"
        context.drawImage(bitmap, 0, 0, width, height)
        return await canvas.convertToBlob({type: "image/jpeg", quality: QUALITY})
    } finally {
        bitmap.close()
    }
}
