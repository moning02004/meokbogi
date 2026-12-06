// 사진을 줄이는 워커. 큰 사진을 열고 그리는 일(수백 ms)이 화면 스레드를 막으면 시트가 버벅이므로 여기서 한다.
import {resizeToJpeg} from "@/lib/photo_resize"

self.onmessage = async (event: MessageEvent<{ id: number; file: Blob }>) => {
    const {id, file} = event.data
    try {
        const blob = await resizeToJpeg(file)
        self.postMessage({id, blob})
    } catch {
        self.postMessage({id, error: true})
    }
}
