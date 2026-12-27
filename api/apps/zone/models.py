from django.contrib.auth.models import User
from django.db import models


class Zone(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    name = models.CharField(max_length=100)


class Category(models.Model):
    # 2.0: 카테고리는 장소가 아니라 사용자에게 속한다. 우리집·회사 어디서든 같은 "치킨"을 쓴다.
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="categories")
    keyword = models.CharField(max_length=100)


class ZoneMember(models.Model):
    """장소를 같이 쓰는 사람. 장소를 만든 사람(zone.user)은 여기에 없고 늘 주인이다.

    구성원은 주인과 똑같이 그 장소의 음식점·지점·리뷰·사진을 보고 쓴다 (남의 리뷰는 못 고친다).
    장소 이름 바꾸기·지우기와 구성원 관리는 주인만 한다. 카테고리는 주인의 것을 같이 쓴다.
    """
    zone = models.ForeignKey(Zone, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="zone_memberships")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["zone", "user"], name="unique_zone_member"),
        ]
