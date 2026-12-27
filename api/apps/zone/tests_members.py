"""장소 같이 쓰기: 주인이 아이디로 구성원을 넣으면 구성원도 그 장소의 음식점·리뷰를 같이 쓴다."""
from django.contrib.auth.models import User
from django.test import Client, TestCase
from django.urls import reverse

from apps.restaurant.models import Restaurant, RestaurantReview
from apps.restaurant.testing import make_category, make_restaurant, make_review
from apps.zone.models import Category, Zone, ZoneMember


def login(username):
    client = Client()
    client.login(username=username, password="123")
    return client


class ZoneMembersTestCase(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="owner", password="123", first_name="주인")
        self.friend = User.objects.create_user(username="friend", password="123", first_name="친구")
        self.stranger = User.objects.create_user(username="stranger", password="123")
        self.zone = Zone.objects.create(user=self.owner, name="회사")
        self.category = make_category(self.zone, "치킨")
        self.restaurant = make_restaurant(category=self.category, name="맛닭")
        self.owner_review = make_review(restaurant=self.restaurant, user=self.owner, ordered_at="2026-12-01", point=1)
        self.as_owner = login("owner")
        self.as_friend = login("friend")
        self.as_stranger = login("stranger")

    def add_friend(self):
        return self.as_owner.post(reverse("zone-members", kwargs={"zone_pk": self.zone.pk}), {"username": "friend"})

    # 구성원 넣고 빼기
    def test_owner_adds_member_by_username(self):
        response = self.add_friend()
        self.assertEqual(response.status_code, 201)
        self.assertEqual([(row["username"], row["is_owner"]) for row in response.json()],
                         [("owner", True), ("friend", False)])
        self.assertTrue(ZoneMember.objects.filter(zone=self.zone, user=self.friend).exists())

    def test_username_is_case_insensitive(self):
        response = self.as_owner.post(reverse("zone-members", kwargs={"zone_pk": self.zone.pk}), {"username": " FRIEND "})
        self.assertEqual(response.status_code, 201)

    def test_add_member_errors(self):
        url = reverse("zone-members", kwargs={"zone_pk": self.zone.pk})
        self.assertIn("찾지 못했어요", self.as_owner.post(url, {"username": "nobody"}).json()["username"][0])
        self.assertIn("이미 함께", self.as_owner.post(url, {"username": "owner"}).json()["username"][0])
        self.add_friend()
        self.assertIn("이미 구성원", self.as_owner.post(url, {"username": "friend"}).json()["username"][0])

    def test_only_owner_adds_members(self):
        self.add_friend()
        url = reverse("zone-members", kwargs={"zone_pk": self.zone.pk})
        self.assertEqual(self.as_friend.post(url, {"username": "stranger"}).status_code, 403)
        # 남의 장소는 있는지도 모른다
        self.assertEqual(self.as_stranger.post(url, {"username": "stranger"}).status_code, 404)
        self.assertEqual(self.as_stranger.get(url).status_code, 404)

    def test_member_sees_members(self):
        self.add_friend()
        response = self.as_friend.get(reverse("zone-members", kwargs={"zone_pk": self.zone.pk}))
        self.assertEqual([row["name"] for row in response.json()], ["주인", "친구"])

    def test_member_leaves_and_owner_removes(self):
        self.add_friend()
        stranger_member = ZoneMember.objects.create(zone=self.zone, user=self.stranger)
        # 구성원은 남을 못 뺀다
        url = reverse("zone-member-detail", kwargs={"zone_pk": self.zone.pk, "user_pk": self.stranger.pk})
        self.assertEqual(self.as_friend.delete(url).status_code, 403)
        # 주인은 뺄 수 있다
        self.assertEqual(self.as_owner.delete(url).status_code, 204)
        self.assertFalse(ZoneMember.objects.filter(pk=stranger_member.pk).exists())
        # 구성원은 스스로 나간다. 남긴 리뷰는 장소에 남는다
        make_review(restaurant=self.restaurant, user=self.friend, ordered_at="2026-12-02", point=0)
        leave = reverse("zone-member-detail", kwargs={"zone_pk": self.zone.pk, "user_pk": self.friend.pk})
        self.assertEqual(self.as_friend.delete(leave).status_code, 204)
        self.assertEqual(self.as_friend.get(reverse("zones")).json()["count"], 0)
        self.assertEqual(RestaurantReview.objects.filter(user=self.friend).count(), 1)

    # 같이 쓰기
    def test_member_sees_shared_zone(self):
        self.add_friend()
        rows = self.as_friend.get(reverse("zones")).json()["results"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["name"], "회사")
        self.assertFalse(rows[0]["is_owner"])
        self.assertEqual(rows[0]["owner"], "주인")
        self.assertEqual(rows[0]["member_count"], 1)
        # 카테고리는 주인의 것
        self.assertEqual([c["keyword"] for c in rows[0]["category"]], ["치킨"])
        mine = self.as_owner.get(reverse("zones")).json()["results"][0]
        self.assertTrue(mine["is_owner"])

    def test_stranger_sees_nothing(self):
        self.assertEqual(self.as_stranger.get(reverse("zones")).json()["count"], 0)
        self.assertEqual(self.as_stranger.get(reverse("zone-dashboard", kwargs={"zone_pk": self.zone.pk})).status_code, 404)
        self.assertEqual(self.as_stranger.get(reverse("restaurant-info", kwargs={"restaurant_pk": self.restaurant.pk}))
                         .status_code, 404)
        self.assertEqual(self.as_stranger.get(reverse("review-create", kwargs={"restaurant_pk": self.restaurant.pk}))
                         .status_code, 200)  # 목록은 비어 있다
        self.assertEqual(self.as_stranger.get(reverse("review-create", kwargs={"restaurant_pk": self.restaurant.pk}))
                         .json()["count"], 0)

    def test_member_reads_everything_in_zone(self):
        self.add_friend()
        kwargs = {"zone_pk": self.zone.pk}
        self.assertEqual(self.as_friend.get(reverse("zone-dashboard", kwargs=kwargs)).json()["restaurant_count"], 1)
        self.assertEqual(self.as_friend.get(reverse("zone-stats", kwargs=kwargs)).status_code, 200)
        self.assertEqual(self.as_friend.get(reverse("all-restaurants", kwargs=kwargs)).json()["count"], 1)
        self.assertEqual(self.as_friend.get(reverse("my-restaurants")).json()["count"], 1)
        detail = self.as_friend.get(reverse("restaurant-info", kwargs={"restaurant_pk": self.restaurant.pk}))
        self.assertEqual(detail.status_code, 200)
        reviews = self.as_friend.get(reverse("review-create", kwargs={"restaurant_pk": self.restaurant.pk})).json()
        self.assertEqual(reviews["results"][0]["author"], "주인")
        self.assertFalse(reviews["results"][0]["is_mine"])

    def test_member_adds_restaurant_with_owner_categories(self):
        self.add_friend()
        url = reverse("all-restaurants", kwargs={"zone_pk": self.zone.pk})
        response = self.as_friend.post(url, {"name": "새집", "category_ids": [self.category.pk]})
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(Restaurant.objects.get(name="새집").zone_id, self.zone.pk)
        # 구성원 자기 카테고리는 이 장소에 못 붙인다
        own = Category.objects.create(user=self.friend, keyword="피자")
        response = self.as_friend.post(url, {"name": "피자집", "category_ids": [own.pk]})
        self.assertEqual(response.status_code, 400)

    def test_member_creates_category_for_shared_zone(self):
        self.add_friend()
        response = self.as_friend.post(reverse("category-list"), {"keyword": "족발", "zone": self.zone.pk})
        self.assertEqual(response.status_code, 201)
        self.assertTrue(Category.objects.filter(user=self.owner, keyword="족발").exists())
        # 쓸 수 없는 장소는 안 된다
        other = Zone.objects.create(user=self.stranger, name="남의 집")
        response = self.as_friend.post(reverse("category-list"), {"keyword": "회", "zone": other.pk})
        self.assertEqual(response.status_code, 400)

    def test_member_edits_restaurant_and_writes_reviews(self):
        self.add_friend()
        info = reverse("restaurant-info", kwargs={"restaurant_pk": self.restaurant.pk})
        response = self.as_friend.patch(info, {"description": "바삭"}, content_type="application/json")
        self.assertEqual(response.status_code, 200)

        reviews = reverse("review-create", kwargs={"restaurant_pk": self.restaurant.pk})
        response = self.as_friend.post(reviews, {"ordered_at": "2026-12-03", "point": 1, "menu": "후라이드"})
        self.assertEqual(response.status_code, 201, response.content)
        self.assertTrue(response.json()["is_mine"])
        self.assertEqual(response.json()["author"], "친구")

        branches = reverse("branches", kwargs={"restaurant_pk": self.restaurant.pk})
        self.assertEqual(self.as_friend.post(branches, {"name": "역삼점"}).status_code, 201)

    def test_review_is_edited_only_by_its_author(self):
        self.add_friend()
        url = reverse("review-delete", kwargs={"restaurant_pk": self.restaurant.pk, "review_pk": self.owner_review.pk})
        self.assertEqual(self.as_friend.get(url).status_code, 200)
        self.assertEqual(self.as_friend.patch(url, {"content": "x"}, content_type="application/json").status_code, 403)
        self.assertEqual(self.as_friend.delete(url).status_code, 403)
        self.assertTrue(RestaurantReview.objects.filter(pk=self.owner_review.pk).exists())
        self.assertEqual(self.as_owner.delete(url).status_code, 204)

    def test_only_owner_renames_or_deletes_zone(self):
        self.add_friend()
        url = reverse("zone-delete", kwargs={"zone_pk": self.zone.pk})
        self.assertEqual(self.as_friend.patch(url, {"name": "바뀜"}, content_type="application/json").status_code, 403)
        self.assertEqual(self.as_friend.delete(url).status_code, 403)
        self.assertTrue(Zone.objects.filter(pk=self.zone.pk).exists())

    def test_my_info_counts_shared_zone_and_my_reviews(self):
        self.add_friend()
        make_review(restaurant=self.restaurant, user=self.friend, ordered_at="2026-12-02", point=0)
        me = self.as_friend.get(reverse("my-info")).json()
        self.assertEqual((me["zone_count"], me["restaurant_count"], me["review_count"]), (1, 1, 1))
        owner = self.as_owner.get(reverse("my-info")).json()
        self.assertEqual(owner["review_count"], 1)

    def test_zone_list_not_duplicated_by_members(self):
        self.add_friend()
        ZoneMember.objects.create(zone=self.zone, user=self.stranger)
        self.assertEqual(self.as_owner.get(reverse("zones")).json()["count"], 1)
        self.assertEqual(self.as_owner.get(reverse("zones")).json()["results"][0]["member_count"], 2)
        dashboard = self.as_owner.get(reverse("zone-dashboard", kwargs={"zone_pk": self.zone.pk})).json()
        self.assertEqual(dashboard["review_count"], 1)
