import re
from datetime import date, timedelta

from django.db.models import Avg, CharField, Count, Max, Q, Subquery, Value, prefetch_related_objects
from django.db.models.functions import Coalesce, Concat
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import ListCreateAPIView, RetrieveAPIView, RetrieveUpdateDestroyAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.restaurant.menus import normalize_menu
from apps.restaurant.models import Restaurant
from apps.restaurant.serializers import RestaurantListSerializer
from apps.restaurant.views import annotate_restaurants, ordered_tags, sort_restaurants
from apps.zone.access import zones_for
from apps.zone.models import Category, ZoneMember
from apps.zone.serializers import (
    CategoryManageSerializer,
    ZoneDashboardSerializer,
    ZoneListSerializer,
    ZoneMemberAddSerializer,
    member_rows,
)
from apps.zone.stats import (
    DASHBOARD_MONTHS,
    STATS_MONTHS,
    category_visits,
    month_days,
    month_starts,
    monthly_visits,
    zone_visits,
)

# 이 기간보다 오래 안 간 만족스러운 음식점을 "오랜만에 가볼 만한 곳"으로 보여준다
FORGOTTEN_AFTER_DAYS = 30


class ZoneViewSet(viewsets.ModelViewSet):
    serializer_class = ZoneListSerializer

    def get_queryset(self):
        # 내 장소와 구성원으로 들어간 장소
        return zones_for(self.request.user.id).select_related("user").annotate(
            member_count=Count("members", distinct=True),
            latest_ordered_at=Coalesce(Max("restaurant__review_set__ordered_at"),
                                       date(2000, 1, 1))
        ).order_by("-latest_ordered_at", "id")


class ZoneDetailAPIView(RetrieveUpdateDestroyAPIView):
    # 이름 바꾸기(PATCH)와 삭제 — 주인만. 구성원은 볼 수만 있다 (나가기는 members/<내 id> DELETE)
    serializer_class = ZoneListSerializer
    lookup_url_kwarg = "zone_pk"

    def get_queryset(self):
        return zones_for(self.request.user.id).select_related("user")

    def get_object(self):
        zone = super().get_object()
        if self.request.method != "GET" and zone.user_id != self.request.user.id:
            raise PermissionDenied("장소를 만든 사람만 이름을 바꾸거나 지울 수 있어요.")
        return zone


class ZoneDashboardAPIView(RetrieveAPIView):
    serializer_class = ZoneDashboardSerializer

    def get_object(self):
        # 서버 로컬 시각이 아니라 settings.TIME_ZONE(Asia/Seoul) 기준 날짜로 "이번 달"을 잡는다
        current_date = timezone.localdate()

        queryset = zones_for(self.request.user.id).select_related("user")
        queryset = queryset.annotate(
            restaurant_count=Count("restaurant", distinct=True),
            review_count=Count("restaurant__review_set", distinct=True),
            # 같은 날 같은 가게에서 메뉴 여러 개를 기록해도 방문은 1번
            monthly_visited_count=Count(
                Concat("restaurant__pk", Value("_"), "restaurant__review_set__ordered_at", output_field=CharField()),
                filter=Q(restaurant__review_set__ordered_at__year=current_date.year,
                         restaurant__review_set__ordered_at__month=current_date.month),
                distinct=True,
            ),
        )
        zone = get_object_or_404(queryset, pk=self.kwargs["zone_pk"])

        restaurants = Restaurant.objects.filter(zone=zone).annotate(
            review_avg=Coalesce(Avg("review_set__point"), 0.0),
            review_count=Count("review_set"),
            latest_ordered_at=Max("review_set__ordered_at"),
            ordered_count=Count("review_set__ordered_at", distinct=True),
        ).filter(latest_ordered_at__isnull=False)

        # 믿고 먹는 곳: 2번 이상 가서 평균 만족도 0.6 이상
        zone.delicious_restaurants = list(
            restaurants.filter(ordered_count__gte=2, review_avg__gte=0.6).order_by("-review_avg", "-latest_ordered_at")[:5])
        zone.recently_ordered_restaurants = list(restaurants.order_by("-latest_ordered_at", "-id")[:3])
        # 만족했는데 한동안 안 간 곳. 개인 기록이라서 꺼내줄 수 있는 추천이다.
        zone.forgotten_restaurants = list(restaurants.filter(
            review_avg__gte=0.6, latest_ordered_at__lt=current_date - timedelta(days=FORGOTTEN_AFTER_DAYS),
        ).order_by("latest_ordered_at", "-review_avg")[:5])
        # 세 목록의 카테고리 태그를 한 번에 읽는다
        prefetch_related_objects(zone.delicious_restaurants + zone.recently_ordered_restaurants
                                 + zone.forgotten_restaurants, ordered_tags())

        # 홈 카드의 작은 차트: 최근 여섯 달
        starts = month_starts(current_date, DASHBOARD_MONTHS)
        zone.monthly_visits = monthly_visits(zone_visits(zone, starts[0]), starts)
        return zone


class ZoneStatsAPIView(APIView):
    """통계 화면: 최근 12개월의 월별 방문과 카테고리별 방문."""

    def get(self, request, *args, **kwargs):
        zone = get_object_or_404(zones_for(request.user.id), pk=self.kwargs["zone_pk"])
        starts = month_starts(timezone.localdate(), STATS_MONTHS)
        visits = zone_visits(zone, starts[0])
        return Response({
            "months": monthly_visits(visits, starts),
            "categories": category_visits(visits),
            "visit_count": len(visits),
        })


class ZoneMonthAPIView(APIView):
    """통계 화면에서 고른 한 달: 기록을 남긴 날과 그날 간 음식점 (달력과 날짜별 목록)."""

    def get(self, request, *args, **kwargs):
        zone = get_object_or_404(zones_for(request.user.id), pk=self.kwargs["zone_pk"])
        matched = re.fullmatch(r"(\d{4})-(0[1-9]|1[0-2])", self.kwargs["month"])
        if not matched:
            raise ValidationError({"month": "달은 2026-10 처럼 적어주세요."})
        return Response({"month": self.kwargs["month"],
                         "days": month_days(zone, int(matched.group(1)), int(matched.group(2)))})


class ZoneMembersAPIView(APIView):
    """장소를 같이 쓰는 사람들 (GET, 주인이 맨 앞)과 아이디로 추가 (POST {username}, 주인만)."""

    def get_zone(self):
        return get_object_or_404(zones_for(self.request.user.id).select_related("user"), pk=self.kwargs["zone_pk"])

    def get(self, request, *args, **kwargs):
        return Response(member_rows(self.get_zone(), request.user.id))

    def post(self, request, *args, **kwargs):
        zone = self.get_zone()
        if zone.user_id != request.user.id:
            raise PermissionDenied("장소를 만든 사람만 구성원을 추가할 수 있어요.")
        serializer = ZoneMemberAddSerializer(data=request.data, context={"zone": zone})
        serializer.is_valid(raise_exception=True)
        ZoneMember.objects.create(zone=zone, user=serializer.validated_data["user"])
        return Response(member_rows(zone, request.user.id), status=201)


class ZoneMemberDetailAPIView(APIView):
    """구성원 빼기 (DELETE). 주인은 누구든 뺄 수 있고, 구성원은 자기만 (= 나가기).

    나가도 그 사람이 남긴 리뷰·사진은 장소에 남는다.
    """

    def delete(self, request, *args, **kwargs):
        zone = get_object_or_404(zones_for(request.user.id), pk=self.kwargs["zone_pk"])
        user_id = self.kwargs["user_pk"]
        if zone.user_id != request.user.id and user_id != request.user.id:
            raise PermissionDenied("장소를 만든 사람만 다른 구성원을 뺄 수 있어요.")
        member = get_object_or_404(ZoneMember, zone=zone, user_id=user_id)
        member.delete()
        return Response(status=204)


class CategoryListAPIView(ListCreateAPIView):
    """내 카테고리 목록(GET)과 추가(POST). 장소와 상관없이 한 벌이다."""
    serializer_class = CategoryManageSerializer
    # 카테고리는 많아야 수십 개이고 화면에서 전체 목록으로 쓰므로 끊지 않는다
    pagination_class = None

    def get_queryset(self):
        return with_restaurant_counts(self.request.user.id).order_by("id")

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.request.method == "GET":
            context["zone_counts"] = zone_counts_by_category(self.request.user.id)
        return context

    def perform_create(self, serializer):
        # 같이 쓰는 장소에서 음식점을 등록하다 만들면 그 장소 주인의 카테고리가 된다 (장소는 주인의 카테고리를 쓴다)
        owner_id = self.request.user.id
        zone_id = self.request.data.get("zone") if hasattr(self.request.data, "get") else None
        if zone_id not in (None, ""):
            zone = zones_for(self.request.user.id).filter(pk=zone_id).first() if str(zone_id).isdigit() else None
            if zone is None:
                raise ValidationError({"zone": "쓸 수 있는 장소가 아니에요."})
            owner_id = zone.user_id
        ensure_unique_keyword(owner_id, serializer.validated_data["keyword"])
        serializer.save(user_id=owner_id)


def with_restaurant_counts(user_id):
    return Category.objects.filter(user_id=user_id).annotate(
        restaurant_count=Count("restaurants", distinct=True),
        # 이 카테고리만 붙은 음식점 수. 0이 아니면 지울 수 없다 (그 음식점이 카테고리 없이 남는다)
        exclusive_restaurant_count=Count("restaurants", distinct=True,
                                         filter=Q(restaurants__in=Subquery(single_tag_restaurants(user_id)))),
    )


def zone_counts_by_category(user_id):
    """{카테고리 id: [{"id", "name", "count"}, ...]} 장소 순서대로. 쿼리 한 번."""
    tags = Restaurant.categories.through.objects.filter(category__user_id=user_id).values(
        "category_id", "restaurant__zone_id", "restaurant__zone__name",
    ).annotate(count=Count("restaurant_id")).order_by("category_id", "restaurant__zone_id")
    result = {}
    for row in tags:
        result.setdefault(row["category_id"], []).append(
            {"id": row["restaurant__zone_id"], "name": row["restaurant__zone__name"], "count": row["count"]})
    return result


class CategoryRestaurantsAPIView(APIView):
    """카테고리 하나의 음식점을 장소별로 묶어서. 카테고리 관리 화면에서 펼쳐 볼 때 쓴다."""

    def get(self, request, *args, **kwargs):
        category = get_object_or_404(Category, pk=self.kwargs["category_pk"], user_id=request.user.id)
        restaurants = annotate_restaurants(Restaurant.objects.filter(categories=category).select_related("zone"))
        restaurants = sort_restaurants(restaurants, "recent")

        groups = {}
        for restaurant in restaurants:
            group = groups.setdefault(restaurant.zone_id, {"zone": {"id": restaurant.zone_id, "name": restaurant.zone.name},
                                                           "restaurants": []})
            group["restaurants"].append(restaurant)
        return Response([{**groups[zone_id], "restaurants": RestaurantListSerializer(groups[zone_id]["restaurants"],
                                                                                     many=True).data}
                         for zone_id in sorted(groups)])


def ensure_unique_keyword(user_id, keyword, exclude_pk=None):
    # "돈 까스"와 "돈까스"처럼 공백·대소문자만 다른 카테고리가 생기지 않게 한다 (화면의 중복 검사와 같은 기준)
    key = normalize_menu(keyword)
    others = Category.objects.filter(user_id=user_id).exclude(pk=exclude_pk)
    if any(normalize_menu(other) == key for other in others.values_list("keyword", flat=True)):
        raise ValidationError({"keyword": f"'{keyword}'은(는) 이미 있는 카테고리예요."})


class CategoryDetailAPIView(RetrieveUpdateDestroyAPIView):
    # 이름 바꾸기(PATCH)와 삭제
    serializer_class = CategoryManageSerializer
    lookup_url_kwarg = "category_pk"

    def perform_update(self, serializer):
        keyword = serializer.validated_data.get("keyword")
        if keyword is not None:
            ensure_unique_keyword(serializer.instance.user_id, keyword, exclude_pk=serializer.instance.pk)
        serializer.save()

    def get_queryset(self):
        # 이름을 바꿔도 묶인 음식점 수는 그대로라 응답에 미리 센 값을 쓴다 (음식점마다 다시 세지 않게)
        return with_restaurant_counts(self.request.user.id)

    def perform_destroy(self, instance):
        # 카테고리는 태그라 지워도 음식점은 남는다. 다만 이 카테고리 하나만 붙은 음식점이 카테고리 없이 남지 않게 막는다.
        alone = instance.exclusive_restaurant_count
        if alone:
            raise ValidationError({"detail": f"이 카테고리만 붙은 음식점이 {alone}곳 있어요. "
                                             f"그 음식점에 다른 카테고리를 붙인 뒤 지워주세요."})
        instance.delete()


def single_tag_restaurants(user_id):
    """카테고리가 하나만 붙은 내 음식점 id. 남의 음식점까지 세지 않게 사용자로 좁힌다."""
    return Restaurant.objects.filter(zone__user_id=user_id).annotate(tag_count=Count("categories")) \
        .filter(tag_count=1).values("id")
