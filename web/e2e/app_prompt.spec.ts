import {devices, expect, test} from "@playwright/test";

// 안드로이드 브라우저·웹뷰에서 처음 열면 '앱 다운로드' 시트, 닫으면 그대로 쓰고 다시 묻지 않는다. PC·먹보기 앱 안에서는 안 뜬다.
test.describe("앱 다운로드 안내", () => {
    test.use({storageState: {cookies: [], origins: []}})

    test("안드로이드: 처음에 뜨고, '웹으로 계속 보기'로 닫으면 다시 안 뜬다", async ({page}) => {
        await page.goto("/login")
        await expect(page.getByRole("heading", {name: "먹보기 앱으로 더 편하게"})).toBeVisible()
        await expect(page.getByRole("link", {name: "앱 다운로드", exact: true})).toHaveAttribute("href", /meokbogi\.apk$|^https?:/)
        await page.getByRole("button", {name: "웹으로 계속 보기"}).click()
        await expect(page.getByRole("heading", {name: "먹보기 앱으로 더 편하게"})).toHaveCount(0)
        await expect(page.getByLabel("아이디")).toBeVisible()  // 그대로 쓸 수 있다

        await page.reload()
        await expect(page.getByLabel("아이디")).toBeVisible()
        await expect(page.getByRole("heading", {name: "먹보기 앱으로 더 편하게"})).toHaveCount(0)
    })

    test.describe("PC", () => {
        const pc = devices["Desktop Chrome"]
        test.use({userAgent: pc.userAgent, viewport: pc.viewport, isMobile: false, hasTouch: false, deviceScaleFactor: 1})
        test("PC 에서는 뜨지 않는다", async ({page}) => {
            await page.goto("/login")
            await expect(page.getByLabel("아이디")).toBeVisible()
            await expect(page.getByRole("heading", {name: "먹보기 앱으로 더 편하게"})).toHaveCount(0)
        })
    })

    test.describe("먹보기 앱 안", () => {
        test.use({userAgent: devices["Pixel 7"].userAgent + " MeokbogiApp/1.0"})
        test("앱(웹뷰) 안에서는 뜨지 않는다", async ({page}) => {
            await page.goto("/login")
            await expect(page.getByLabel("아이디")).toBeVisible()
            await expect(page.getByRole("heading", {name: "먹보기 앱으로 더 편하게"})).toHaveCount(0)
        })
    })
})
