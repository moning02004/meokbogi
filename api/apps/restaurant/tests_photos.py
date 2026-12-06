import io
import shutil
import tempfile
from datetime import date, timedelta

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from PIL import Image

from apps.restaurant.models import ReviewPhoto
from apps.restaurant.photos import MAX_PHOTOS_PER_REVIEW
from apps.restaurant.testing import make_category, make_restaurant, make_review
from apps.zone.models import Zone

MEDIA = tempfile.mkdtemp(prefix="meokbogi-test-media-")


def jpeg_bytes(size=(3000, 2000), exif_orientation=None, gps=False):
    image = Image.new("RGB", size, (200, 80, 40))
    exif = Image.Exif()
    if exif_orientation:
        exif[0x0112] = exif_orientation
    if gps:
        exif[0x8825] = {1: "N", 2: (37.0, 30.0, 0.0)}
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", exif=exif.tobytes())
    return buffer.getvalue()


def upload(name="photo.jpg", data=None, content_type="image/jpeg"):
    return SimpleUploadedFile(name, data if data is not None else jpeg_bytes(), content_type=content_type)


@override_settings(MEDIA_ROOT=MEDIA)
class ReviewPhotoTestCase(TestCase):

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.user = User.objects.create_user(username="me", password="pw")
        zone = Zone.objects.create(user=self.user, name="집")
        self.restaurant = make_restaurant(make_category(zone, "치킨"), name="교촌")
        self.client.login(username="me", password="pw")

    def post_photo(self, **kwargs):
        return self.client.post(reverse("review-photos"), {"file": upload(**kwargs)})

    def reviews_url(self):
        return reverse("review-create", kwargs={"restaurant_pk": self.restaurant.pk})

    def review_url(self, review_id):
        return reverse("review-delete", kwargs={"restaurant_pk": self.restaurant.pk, "review_pk": review_id})

    def test_upload_resizes_rotates_and_strips_exif(self):
        # 픽셀은 가로(3000x2000)로 누워 있고 EXIF가 "90도 돌려 보라"(6)고 적힌 휴대폰 사진
        response = self.client.post(reverse("review-photos"),
                                    {"file": upload(data=jpeg_bytes(exif_orientation=6, gps=True))})
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertTrue(body["image"].startswith("/media/reviews/"))
        self.assertTrue(body["thumbnail"].endswith("_t.webp"))
        # 세워서 저장되고, 긴 변이 1600으로 줄어든다
        self.assertEqual((body["width"], body["height"]), (1067, 1600))

        photo = ReviewPhoto.objects.get(pk=body["id"])
        with Image.open(photo.image.path) as saved:
            self.assertEqual(saved.format, "WEBP")
            self.assertEqual(len(saved.getexif()), 0)
        with Image.open(photo.thumbnail.path) as thumb:
            self.assertEqual(max(thumb.size), 480)

    def test_rejects_non_image(self):
        response = self.client.post(reverse("review-photos"),
                                    {"file": upload(name="a.jpg", data=b"not an image")})
        self.assertEqual(response.status_code, 400)
        self.assertIn("사진", response.json()["file"])
        self.assertFalse(ReviewPhoto.objects.exists())

    def test_requires_login(self):
        self.client.logout()
        self.assertEqual(self.post_photo().status_code, 401)

    def test_media_is_served_with_long_cache(self):
        image = self.post_photo().json()["thumbnail"]
        response = self.client.get(image)
        self.assertEqual(response.status_code, 200)
        self.assertIn("immutable", response["Cache-Control"])
        self.assertEqual(self.client.get("/media/reviews/xx/nothing.webp").status_code, 404)

    def test_create_review_with_photos_in_order(self):
        first, second = self.post_photo().json()["id"], self.post_photo().json()["id"]
        response = self.client.post(self.reviews_url(), {
            "ordered_at": "2026-12-01", "menu": "간장치킨", "point": 1, "photo_ids": [second, first],
        }, content_type="application/json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual([p["id"] for p in response.json()["photos"]], [second, first])

        listed = self.client.get(self.reviews_url()).json()["results"][0]
        self.assertEqual([p["id"] for p in listed["photos"]], [second, first])

    def test_edit_replaces_photo_list_and_deletes_removed_files(self):
        keep, drop = self.post_photo().json()["id"], self.post_photo().json()["id"]
        review_id = self.client.post(self.reviews_url(), {
            "ordered_at": "2026-12-01", "menu": "간장치킨", "point": 1, "photo_ids": [keep, drop],
        }, content_type="application/json").json()["id"]
        dropped_path = ReviewPhoto.objects.get(pk=drop).image.path
        added = self.post_photo().json()["id"]

        response = self.client.patch(self.review_url(review_id), {"photo_ids": [added, keep]},
                                     content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([p["id"] for p in response.json()["photos"]], [added, keep])
        self.assertFalse(ReviewPhoto.objects.filter(pk=drop).exists())
        with self.assertRaises(FileNotFoundError):
            open(dropped_path, "rb")

        # photo_ids 없이 고치면 사진은 그대로
        response = self.client.patch(self.review_url(review_id), {"content": "또 시킬 것"},
                                     content_type="application/json")
        self.assertEqual([p["id"] for p in response.json()["photos"]], [added, keep])

    def test_cannot_attach_someone_elses_or_attached_photo(self):
        other = User.objects.create_user(username="other", password="pw")
        foreign = ReviewPhoto.objects.create(user=other, key="f" * 32, image="x.webp", thumbnail="x_t.webp")
        response = self.client.post(self.reviews_url(), {
            "ordered_at": "2026-12-01", "menu": "간장치킨", "point": 1, "photo_ids": [foreign.id],
        }, content_type="application/json")
        self.assertEqual(response.status_code, 400)

        photo = self.post_photo().json()["id"]
        self.client.post(self.reviews_url(), {"ordered_at": "2026-12-01", "menu": "a", "photo_ids": [photo]},
                         content_type="application/json")
        # 이미 다른 리뷰에 붙은 사진은 새 리뷰로 옮길 수 없다
        response = self.client.post(self.reviews_url(), {"ordered_at": "2026-12-02", "menu": "b", "photo_ids": [photo]},
                                    content_type="application/json")
        self.assertEqual(response.status_code, 400)

    def test_photo_count_is_limited(self):
        review = make_review(restaurant=self.restaurant, user=self.user, ordered_at=date(2026, 12, 1), menu="a")
        response = self.client.patch(self.review_url(review.id),
                                     {"photo_ids": list(range(1, MAX_PHOTOS_PER_REVIEW + 2))},
                                     content_type="application/json")
        self.assertEqual(response.status_code, 400)

    def test_deleting_review_deletes_files(self):
        photo_id = self.post_photo().json()["id"]
        review_id = self.client.post(self.reviews_url(), {
            "ordered_at": "2026-12-01", "menu": "a", "photo_ids": [photo_id]}, content_type="application/json").json()["id"]
        path = ReviewPhoto.objects.get(pk=photo_id).image.path
        self.assertEqual(self.client.delete(self.review_url(review_id)).status_code, 204)
        self.assertFalse(ReviewPhoto.objects.exists())
        with self.assertRaises(FileNotFoundError):
            open(path, "rb")

    def test_delete_pending_upload_only(self):
        pending = self.post_photo().json()["id"]
        attached = self.post_photo().json()["id"]
        self.client.post(self.reviews_url(), {"ordered_at": "2026-12-01", "menu": "a", "photo_ids": [attached]},
                         content_type="application/json")
        delete = lambda pk: self.client.delete(reverse("review-photo-delete", kwargs={"photo_pk": pk}))  # noqa: E731
        self.assertEqual(delete(attached).status_code, 404)
        self.assertEqual(delete(pending).status_code, 204)

    def test_stale_pending_uploads_are_cleaned_on_next_upload(self):
        stale = self.post_photo().json()["id"]
        ReviewPhoto.objects.filter(pk=stale).update(created_at=timezone.now() - timedelta(days=2))
        self.post_photo()
        self.assertFalse(ReviewPhoto.objects.filter(pk=stale).exists())
        self.assertEqual(ReviewPhoto.objects.count(), 1)
