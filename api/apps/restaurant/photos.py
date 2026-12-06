"""리뷰 사진 저장·정리.

웹은 고른 사진을 기기에서 먼저 줄여(긴 변 1600px) 올리지만, 서버도 받은 그대로 믿지 않는다.
한 번 열어서 다시 그리므로 위치(GPS) 같은 EXIF 정보가 남지 않고, 사진이 아닌 파일은 여기서 걸린다.
"""
import io
import secrets
from datetime import timedelta

from django.core.files.base import ContentFile
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone
from PIL import Image, ImageOps, UnidentifiedImageError

from apps.restaurant.models import ReviewPhoto

# 한 리뷰에 붙일 수 있는 사진 수
MAX_PHOTOS_PER_REVIEW = 6
# 올라오는 파일 하나의 크기. 웹은 줄여서 올리므로 보통 수백 KB다. 줄이지 못한 원본(카메라 사진)까지 받는다.
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
# 압축 폭탄(작은 파일이 열면 수 GB) 막기. 1억 화소 카메라 사진도 들어오는 크기
MAX_PIXELS = 120_000_000
# 리뷰에 붙이지 않고 올려만 둔 사진을 지우기까지의 시간과, 한 사람이 올려 둘 수 있는 개수
STALE_AFTER = timedelta(days=1)
MAX_PENDING_PER_USER = 30

IMAGE_EDGE = 1600
THUMB_EDGE = 480
ACCEPTED_FORMATS = {"JPEG", "MPO", "PNG", "WEBP", "GIF", "HEIF", "AVIF"}


class PhotoError(ValueError):
    """사용자에게 그대로 보여줄 문장을 담는다."""


def _encode(image, edge, quality):
    copy = image.copy()
    copy.thumbnail((edge, edge), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    # exif 를 넘기지 않으므로 메타데이터 없이 저장된다
    copy.save(buffer, format="WEBP", quality=quality, method=4)
    return copy.size, buffer.getvalue()


def prepare_image(upload):
    """올라온 파일을 ((너비, 높이), 본 사진 webp, 작은 사진 webp)로. 사진이 아니면 PhotoError."""
    if upload.size > MAX_UPLOAD_BYTES:
        raise PhotoError(f"사진이 너무 커요. {MAX_UPLOAD_BYTES // (1024 * 1024)}MB까지 올릴 수 있어요.")
    try:
        image = Image.open(upload)
        if image.format not in ACCEPTED_FORMATS:
            raise PhotoError("사진 파일만 올릴 수 있어요. (JPG, PNG, WEBP)")
        if image.width * image.height > MAX_PIXELS:
            raise PhotoError("사진 해상도가 너무 커요.")
        image.load()
    except PhotoError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise PhotoError("사진을 읽지 못했어요. JPG, PNG, WEBP 사진인지 확인해주세요.") from None

    # 휴대폰 사진은 픽셀은 눕혀 두고 EXIF로 "세워서 보라"고 적어 둔다. 지우기 전에 실제로 돌려 둔다.
    image = ImageOps.exif_transpose(image)
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA" if "A" in image.getbands() or image.mode == "P" else "RGB")

    size, full = _encode(image, IMAGE_EDGE, 82)
    _, thumb = _encode(image, THUMB_EDGE, 72)
    return size, full, thumb


def save_photo(user, upload):
    (width, height), full, thumb = prepare_image(upload)
    key = secrets.token_hex(16)
    photo = ReviewPhoto(user=user, key=key, width=width, height=height)
    # 파일 이름은 upload_to(review_photo_path)가 key 뒤에 붙일 꼬리다
    photo.image.save(".webp", ContentFile(full), save=False)
    photo.thumbnail.save("_t.webp", ContentFile(thumb), save=False)
    photo.save()
    return photo


def delete_stale_uploads(user=None):
    """리뷰에 붙이지 않은 채 하루가 지난 사진을 지운다. 지운 개수를 돌려준다."""
    queryset = ReviewPhoto.objects.filter(review__isnull=True, created_at__lt=timezone.now() - STALE_AFTER)
    if user is not None:
        queryset = queryset.filter(user=user)
    count = 0
    # queryset.delete()도 post_delete를 보내지만, 많을 때 한 번에 다 읽지 않게 나눠 지운다
    for photo in queryset.iterator(chunk_size=200):
        photo.delete()
        count += 1
    return count


def pending_count(user):
    return ReviewPhoto.objects.filter(user=user, review__isnull=True).count()


@receiver(post_delete, sender=ReviewPhoto)
def delete_photo_files(sender, instance, **kwargs):
    # 리뷰·음식점·장소를 지워 사진 행이 따라 지워질 때도 불린다 (CASCADE도 신호를 보낸다)
    for field in (instance.image, instance.thumbnail):
        if field.name:
            field.storage.delete(field.name)
