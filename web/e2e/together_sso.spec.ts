import {devices, expect, test} from "@playwright/test";

// 투게더 '연결 앱'(UA 에 TogetherApp/…)으로 열렸는데 로그인 전이면 통합 로그인을 바로 시작한다.
// IdP 는 없으니 API 의 /auth/oidc/config 를 '켜짐'으로 바꾸고, /auth/oidc/start 로 넘어가는지만 본다.
const TOGETHER_UA = devices["Pixel 7"].userAgent + " TogetherApp/1.0"

test.describe("투게더 연결 앱 안 자동 통합 로그인", () => {
    test.beforeEach(async ({page}) => {
        await page.route("**/auth/oidc/config", (r) => r.fulfill({json: {enabled: true, label: "통합 로그인"}}))
        await page.route("**/auth/oidc/start**", (r) => r.fulfill({contentType: "text/html", body: "<h1>IdP</h1>"}))
    })

    test.describe("투게더 안", () => {
        test.use({userAgent: TOGETHER_UA})

        test("첫 화면에서 바로 통합 로그인으로 넘어간다", async ({page}) => {
            await page.goto("/")
            await expect(page).toHaveURL(/\/auth\/oidc\/start\?next=%2Fhome$/)
        })

        test("통합 로그인이 실패해 돌아왔으면 다시 시작하지 않고 이유를 보여 준다", async ({page}) => {
            await page.goto("/login?sso_error=no_account")
            await expect(page.getByText("먹보기에 등록되지 않은 계정이에요.", {exact: false})).toBeVisible()
            await expect(page).toHaveURL(/\/login$/)
        })

        test("먹보기에서 로그아웃했으면 자동으로 다시 들어가지 않는다", async ({page}) => {
            await page.goto("/login?sso_error=x")  // 먼저 이 사이트를 열어 localStorage 를 쓸 수 있게
            await page.evaluate(() => localStorage.setItem("ssoAutoOff", "1"))
            await page.goto("/login")
            await expect(page.getByLabel("아이디")).toBeVisible()
            await expect(page).toHaveURL(/\/login$/)
        })
    })

    test("투게더 밖(일반 브라우저)에서는 자동으로 넘어가지 않는다", async ({page}) => {
        await page.goto("/login")
        await expect(page.getByLabel("아이디")).toBeVisible()
        await expect(page.getByRole("link", {name: "통합 로그인"})).toBeVisible()
    })
})
