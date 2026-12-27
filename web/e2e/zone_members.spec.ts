import {expect, test} from "@playwright/test";
import {Api, category, createUser, loginUi} from "./helpers";

// 장소 같이 쓰기: 만든 사람이 아이디로 구성원을 넣으면, 구성원도 그 장소의 음식점·리뷰를 같이 쓴다
test.describe("장소 같이 쓰기", () => {
    test("아이디로 구성원을 넣고, 구성원은 같은 음식점에 리뷰를 남긴다", async ({page, browser, request}) => {
        const owner = createUser()
        const friend = createUser()
        const ownerApi = await Api.login(request, owner)
        const zone = await ownerApi.createZone("회사")
        const restaurant = await ownerApi.createRestaurant(zone.id, category(zone, "치킨").id, "맛닭")
        await ownerApi.createReview(restaurant.id, {menu: "후라이드", content: "주인 리뷰"})

        // 만든 사람: 내정보 › 장소 관리 › 회사 › 아이디로 추가
        await loginUi(page, owner)
        await expect(page.getByText("회사 기록")).toBeVisible()
        await page.getByRole("button", {name: "내정보"}).click()
        await page.getByRole("button", {name: /^회사/}).click()
        await page.getByLabel("같이 쓸 사람의 아이디").fill(friend.username)
        await page.getByRole("button", {name: "추가", exact: true}).click()
        await expect(page.getByRole("list", {name: "같이 쓰는 사람"}).getByText(`${friend.username} · 구성원`)).toBeVisible()

        // 없는 아이디는 알려 준다
        await page.getByLabel("같이 쓸 사람의 아이디").fill("no_such_user_x")
        await page.getByRole("button", {name: "추가", exact: true}).click()
        await expect(page.getByRole("alert").filter({hasText: "찾지 못했어요"})).toBeVisible()

        // 구성원: 로그인하면 회사가 보이고, 같은 음식점에 리뷰를 남길 수 있다
        const friendApi = await Api.login(request, friend)
        await friendApi.createReview(restaurant.id, {menu: "양념", content: "친구 리뷰"})

        const context = await browser.newContext({...test.info().project.use})
        const friendPage = await context.newPage()
        await loginUi(friendPage, friend)
        await expect(friendPage.getByText("회사 기록")).toBeVisible()
        await friendPage.goto(`/restaurant/${restaurant.id}`)
        await friendPage.getByRole("tab", {name: "리뷰 보기"}).or(friendPage.getByRole("button", {name: "리뷰 보기"})).click()
        await expect(friendPage.getByText("주인 리뷰")).toBeVisible()
        await expect(friendPage.getByText("친구 리뷰")).toBeVisible()
        // 남의 리뷰에는 작성자 이름이 붙고 고치기 메뉴가 없다. 내 리뷰에는 있다
        await expect(friendPage.getByRole("button", {name: "리뷰 메뉴 열기"})).toHaveCount(1)
        await expect(friendPage.getByText("테스터", {exact: true})).toHaveCount(1)

        // 내정보의 장소 관리: 누가 만든 장소인지 보이고 나갈 수 있다
        await friendPage.goto("/home")
        await friendPage.getByRole("button", {name: "내정보"}).click()
        await expect(friendPage.getByText("테스터님이 만든 장소 · 같이 써요")).toBeVisible()
        await friendPage.getByRole("button", {name: /^회사/}).click()
        await expect(friendPage.getByLabel("같이 쓸 사람의 아이디")).toHaveCount(0)
        await friendPage.getByRole("button", {name: "이 장소에서 나가기"}).click()
        await friendPage.getByRole("button", {name: "나가기", exact: true}).click()
        await expect(friendPage).toHaveURL(/\/zone\/add$/)
        await context.close()

        // 나가도 남긴 리뷰는 남는다
        expect((await ownerApi.reviews(restaurant.id)).count).toBe(2)
    })
})

test.describe("앱 다운로드 링크", () => {
    test("로그인 화면과 내정보에 있다 (브라우저에서)", async ({page, request}) => {
        await page.goto("/login")
        await expect(page.getByRole("link", {name: "안드로이드 앱 다운로드"})).toHaveAttribute("href", /meokbogi\.apk$/)

        const user = createUser()
        await (await Api.login(request, user)).createZone("우리집")
        await loginUi(page, user)
        await expect(page.getByText("우리집 기록")).toBeVisible()
        await page.getByRole("button", {name: "내정보"}).click()
        await expect(page.getByRole("link", {name: /안드로이드 앱 다운로드/})).toBeVisible()
    })
})
