import {expect, test} from "@playwright/test";
import {Api, createUser, loginUi} from "./helpers";

// 첫 화면("/", 홈 화면 앱의 시작 주소): 로그인돼 있으면 바로 홈, 아니면 소개
test.describe("첫 화면", () => {
    test("로그인하지 않았으면 소개를 보여준다", async ({page}) => {
        await page.goto("/")
        await expect(page.getByRole("heading", {name: /먹어본 것만/})).toBeVisible()
        await expect(page).toHaveURL(/\/$/)

        await page.getByRole("button", {name: "기록하러 가기"}).first().click()
        await expect(page).toHaveURL(/\/login$/)
    })

    test("로그인돼 있으면 소개 없이 홈으로 들어간다", async ({page, request}) => {
        const user = createUser()
        await (await Api.login(request, user)).createZone("우리집")
        await loginUi(page, user)
        await expect(page.getByText("우리집 기록")).toBeVisible()

        await page.goto("/")
        await expect(page).toHaveURL(/\/home$/)
        await expect(page.getByText("우리집 기록")).toBeVisible()
    })

    test("새로 연 탭(앱을 새로 켠 것과 같음)에서도 로그인 유지 쿠키로 바로 홈에 들어간다", async ({page, context, request}) => {
        const user = createUser()
        await (await Api.login(request, user)).createZone("우리집")
        await loginUi(page, user)
        await expect(page.getByText("우리집 기록")).toBeVisible()

        // 새 탭은 sessionStorage(토큰)가 비어 있고 쿠키만 같다
        const fresh = await context.newPage()
        await fresh.goto("/")
        await expect(fresh).toHaveURL(/\/home$/)
        await expect(fresh.getByText("우리집 기록")).toBeVisible()
        // 소개는 한 번도 그려지지 않는다
        await expect(fresh.getByRole("heading", {name: /먹어본 것만/})).toHaveCount(0)
    })
})
