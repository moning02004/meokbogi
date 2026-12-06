import {expect, test} from "@playwright/test";
import {execFileSync} from "node:child_process";
import {mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {Api, category, createUser, loginUi} from "./helpers";
import {API_DIR, PYTHON} from "./env";

// 휴대폰 사진만 한 크기(4000x3000, 잡음이 있어 수 MB)의 JPEG. 화면이 줄여서 올리는지 본다.
function cameraPhoto(name: string) {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "meokbogi-e2e-")), name)
    execFileSync(PYTHON, ["-c",
        `from PIL import Image; Image.effect_noise((4000, 3000), 40).convert("RGB").save(${JSON.stringify(file)}, quality=95)`,
    ], {cwd: API_DIR, stdio: "pipe"})
    return file
}

type Photo = { id: number; width: number; height: number; thumbnail: string }

test.describe("리뷰 사진", () => {
    test("사진을 붙여 기록하고, 목록에서 눌러 크게 본 뒤, 고칠 때 한 장을 뺀다", async ({page, request}) => {
        const user = createUser()
        const api = await Api.login(request, user)
        const zone = await api.createZone("우리집")
        const restaurant = await api.createRestaurant(zone.id, category(zone, "치킨").id, "교촌치킨")
        await loginUi(page, user)
        await expect(page.getByText("우리집 기록")).toBeVisible()
        await page.goto(`/restaurant/${restaurant.id}`)

        await page.getByRole("button", {name: "먹은 메뉴 기록하기"}).click()
        const sheet = page.getByRole("dialog", {name: "먹은 메뉴 기록"})
        await sheet.getByRole("combobox", {name: /^메뉴/}).fill("허니콤보")

        const uploads: number[] = []
        page.on("request", (req) => {
            if (req.url().endsWith("/review-photos") && req.method() === "POST") uploads.push(req.postDataBuffer()?.length ?? 0)
        })
        await sheet.locator("input[type=file]").setInputFiles([cameraPhoto("a.jpg"), cameraPhoto("b.jpg")])
        await expect(sheet.getByText("(선택 · 2/6)")).toBeVisible()
        // 다 올라가기 전에 눌러도 기다렸다가 함께 저장한다
        await sheet.getByRole("button", {name: "기록하기"}).click()
        await expect(page.getByText("기록했어요.")).toBeVisible()

        // 기기에서 줄여서 올렸다 (원본은 수 MB)
        expect(uploads).toHaveLength(2)
        for (const size of uploads) expect(size).toBeLessThan(1024 * 1024)
        const review = (await api.reviews(restaurant.id)).results[0] as unknown as { id: number; photos: Photo[] }
        expect(review.photos).toHaveLength(2)
        expect(review.photos[0]).toMatchObject({width: 1600, height: 1200})

        await page.getByRole("tab", {name: "리뷰 보기"}).click()
        await page.getByRole("button", {name: "사진 2 크게 보기"}).click()
        const viewer = page.getByRole("dialog", {name: "사진 보기"})
        await expect(viewer.getByText("2 / 2")).toBeVisible()
        await expect(viewer.getByRole("img", {name: "사진 2"})).toBeVisible()
        await viewer.getByRole("button", {name: "닫기"}).click()
        await expect(viewer).toBeHidden()

        await page.getByRole("button", {name: "리뷰 메뉴 열기"}).click()
        await page.getByRole("button", {name: "리뷰 수정"}).click()
        const edit = page.getByRole("dialog", {name: "리뷰 수정"})
        await expect(edit.getByText("(선택 · 2/6)")).toBeVisible()
        await edit.getByRole("button", {name: "사진 빼기"}).first().click()
        await page.getByRole("button", {name: "수정하기"}).click()
        await expect(page.getByText("리뷰를 고쳤어요.")).toBeVisible()
        await expect(page.getByRole("button", {name: /크게 보기/})).toHaveCount(1)
        const edited = (await api.reviews(restaurant.id)).results[0] as unknown as { photos: Photo[] }
        expect(edited.photos.map((photo) => photo.id)).toEqual([review.photos[1].id])
    })

    test("사진이 아닌 파일은 칸에 다시 시도로 남고 저장을 막는다", async ({page, request}) => {
        const user = createUser()
        const api = await Api.login(request, user)
        const zone = await api.createZone("우리집")
        const restaurant = await api.createRestaurant(zone.id, category(zone, "치킨").id, "교촌치킨")
        await loginUi(page, user)
        await expect(page.getByText("우리집 기록")).toBeVisible()
        await page.goto(`/restaurant/${restaurant.id}`)

        await page.getByRole("button", {name: "먹은 메뉴 기록하기"}).click()
        const sheet = page.getByRole("dialog", {name: "먹은 메뉴 기록"})
        await sheet.getByRole("combobox", {name: /^메뉴/}).fill("허니콤보")
        await sheet.locator("input[type=file]").setInputFiles({name: "fake.jpg", mimeType: "image/jpeg", buffer: Buffer.from("nope")})
        await expect(sheet.getByRole("button", {name: "사진 다시 올리기"})).toBeVisible()
        await sheet.getByRole("button", {name: "기록하기"}).click()
        await expect(sheet.getByText("올리지 못한 사진이 있어요.", {exact: false})).toBeVisible()

        await sheet.getByRole("button", {name: "사진 빼기"}).click()
        await sheet.getByRole("button", {name: "기록하기"}).click()
        await expect(page.getByText("기록했어요.")).toBeVisible()
    })
})
