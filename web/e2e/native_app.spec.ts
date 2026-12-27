import {expect, test, type Page} from "@playwright/test";
import {Api, createUser, loginUi} from "./helpers";

// 먹보기 안드로이드 앱(웹뷰) 안에서 열린 것처럼: 앱이 넣어 주는 것(app/App.tsx pageSetup)과 메시지 다리를 흉내 낸다
async function asNativeApp(page: Page, {result = "latest", safeBottom = 0} = {}) {
    await page.addInitScript(({result, safeBottom}) => {
        const w = window as unknown as Record<string, unknown>
        w.MeokbogiApp = {version: "2026.12.27-5", code: 5, canUpdate: true}
        w.__sent = [] as string[]
        w.ReactNativeWebView = {
            postMessage(data: string) {
                (w.__sent as string[]).push(data)
                setTimeout(() => window.dispatchEvent(new CustomEvent("meokbogi-app", {detail: {type: "update-check", result}})), 50)
            },
        }
        const set = () => document.documentElement?.style.setProperty("--app-safe-bottom", `${safeBottom}px`)
        if (document.documentElement) set(); else document.addEventListener("DOMContentLoaded", set, {once: true})
    }, {result, safeBottom})
}

async function openMyInfo(page: Page, request: Parameters<typeof Api.login>[0]) {
    const user = createUser()
    await (await Api.login(request, user)).createZone("우리집")
    await loginUi(page, user)
    await expect(page.getByText("우리집 기록")).toBeVisible()
    await page.getByRole("button", {name: "내정보"}).click()
    await expect(page.getByText("버전 정보")).toBeVisible()
}

test.describe("먹보기 앱 안", () => {
    test("내정보에서 앱 버전을 보고 업데이트를 확인한다", async ({page, request}) => {
        await asNativeApp(page, {result: "latest"})
        await openMyInfo(page, request)

        await expect(page.getByText("앱 버전")).toBeVisible()
        await expect(page.getByText("2026.12.27-5")).toBeVisible()
        await page.getByRole("button", {name: "업데이트 확인"}).click()
        await expect(page.getByText("최신 버전이에요")).toBeVisible()
        expect(await page.evaluate(() => (window as unknown as {__sent: string[]}).__sent)).toEqual([JSON.stringify({type: "update-check"})])
    })

    test("새 버전이 있으면 앱의 카드로 안내한다", async ({page, request}) => {
        await asNativeApp(page, {result: "update"})
        await openMyInfo(page, request)
        await page.getByRole("button", {name: "업데이트 확인"}).click()
        await expect(page.getByText("새 버전이 있어요")).toBeVisible()
    })

    test("브라우저에서는 앱 버전 줄이 없다", async ({page, request}) => {
        await openMyInfo(page, request)
        await expect(page.getByText("앱 버전")).toHaveCount(0)
    })

    test("하단 메뉴는 앱이 알려 준 시스템 바 높이만큼만 띄운다 (웹과 같은 규칙)", async ({page, request}) => {
        await asNativeApp(page, {safeBottom: 24})
        await openMyInfo(page, request)
        const viewport = page.viewportSize()!
        const bar = (await page.getByRole("navigation", {name: "메뉴"}).boundingBox())!
        expect(Math.round(viewport.height - (bar.y + bar.height))).toBe(24)
    })

    test("브라우저에서 하단 메뉴는 아래에서 10px", async ({page, request}) => {
        await openMyInfo(page, request)
        const viewport = page.viewportSize()!
        const bar = (await page.getByRole("navigation", {name: "메뉴"}).boundingBox())!
        expect(Math.round(viewport.height - (bar.y + bar.height))).toBe(10)
    })
})
