"""누가 어느 장소를 쓸 수 있는지. 장소의 주인(zone.user)과 구성원(ZoneMember).

음식점·리뷰·지점은 장소를 따라간다: '내 장소' 대신 늘 여기의 함수로 거른다.
id 하위 쿼리로 거르므로 구성원 조인 때문에 집계가 부풀지 않는다.
"""
from django.db.models import Q

from apps.zone.models import Zone


def zone_ids(user_id):
    """이 사람이 주인이거나 구성원인 장소 id (하위 쿼리)."""
    return Zone.objects.filter(Q(user_id=user_id) | Q(members__user_id=user_id)).values("id")


def zones_for(user_id):
    return Zone.objects.filter(id__in=zone_ids(user_id))


def can_use(zone, user_id):
    return zone.user_id == user_id or zone.members.filter(user_id=user_id).exists()
