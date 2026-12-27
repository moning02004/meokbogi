from django.contrib.auth.models import User
from rest_framework import serializers

from apps.restaurant.serializers import RestaurantListSerializer
from apps.zone.models import Category, Zone, ZoneMember


def display_name(user):
    return user.first_name or user.username


def member_rows(zone, viewer_id):
    """장소를 쓰는 사람들: 주인이 맨 앞, 그다음 들어온 순서. is_me 는 보는 사람 자신."""
    users = [(zone.user, True)] + [(member.user, False)
                                   for member in zone.members.select_related("user").order_by("created_at", "id")]
    return [{"id": user.id, "username": user.username, "name": display_name(user), "is_owner": is_owner,
             "is_me": user.id == viewer_id} for user, is_owner in users]


class ZoneMemberAddSerializer(serializers.Serializer):
    """아이디로 구성원 추가. context["zone"] 이 필요하다."""
    username = serializers.CharField(max_length=150, trim_whitespace=True)

    def validate(self, attrs):
        zone = self.context["zone"]
        user = User.objects.filter(username__iexact=attrs["username"], is_active=True).first()
        if user is None:
            raise serializers.ValidationError({"username": f"'{attrs['username']}' 아이디를 찾지 못했어요."})
        if user.id == zone.user_id:
            raise serializers.ValidationError({"username": "장소를 만든 사람은 이미 함께 쓰고 있어요."})
        if ZoneMember.objects.filter(zone=zone, user=user).exists():
            raise serializers.ValidationError({"username": f"{display_name(user)}님은 이미 구성원이에요."})
        return {"user": user}


class SharingMixin(serializers.Serializer):
    """같이 쓰는 장소 표시: 내가 주인인지, 주인 이름, 구성원 수(주인 빼고)."""
    is_owner = serializers.SerializerMethodField()
    owner = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()

    def get_is_owner(self, zone):
        request = self.context.get("request")
        return request is not None and zone.user_id == request.user.id

    def get_owner(self, zone):
        return display_name(zone.user)

    def get_member_count(self, zone):
        count = getattr(zone, "member_count", None)
        return zone.members.count() if count is None else count


class CategoryListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "keyword"]


class CategoryManageSerializer(serializers.ModelSerializer):
    """카테고리 관리 화면용. 음식점이 몇 개 묶여 있는지 함께 보여준다."""

    restaurant_count = serializers.SerializerMethodField()
    exclusive_restaurant_count = serializers.SerializerMethodField()
    zones = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ["id", "keyword", "restaurant_count", "exclusive_restaurant_count", "zones"]

    def get_zones(self, instance):
        """이 카테고리의 음식점이 어느 장소에 몇 곳 있는지. 목록 뷰가 한 번에 세어 context에 넣어 둔다."""
        by_category = self.context.get("zone_counts")
        if by_category is None:
            return []
        return by_category.get(instance.id, [])

    # 목록에서는 annotate된 값을 쓰고, 생성·수정 직후처럼 annotate가 없으면 직접 센다
    def get_restaurant_count(self, instance):
        count = getattr(instance, "restaurant_count", None)
        return instance.restaurants.count() if count is None else count

    def get_exclusive_restaurant_count(self, instance):
        count = getattr(instance, "exclusive_restaurant_count", None)
        if count is not None:
            return count
        return sum(1 for restaurant in instance.restaurants.all() if restaurant.categories.count() == 1)


DEFAULT_CATEGORIES = [
    "한식", "일식", "중식", "동남아", "인도", "양식",
    "치킨", "피자", "햄버거", "족발/보쌈", "회", "찜/탕", "분식", "돈까스",
]


class UserCategoriesMixin(serializers.Serializer):
    """장소 응답에 붙이는 카테고리 목록. 카테고리는 사용자에게 속하므로 어느 장소든 같은 목록이다.

    필드 이름은 화면이 쓰던 그대로 category. 장소 여러 개를 내려줄 때 한 번만 읽도록 context에 둔다.
    """
    category = serializers.SerializerMethodField()

    def get_category(self, zone):
        cache = self.context.setdefault("_user_categories", {})
        if zone.user_id not in cache:
            cache[zone.user_id] = CategoryListSerializer(
                Category.objects.filter(user_id=zone.user_id).order_by("id"), many=True).data
        return cache[zone.user_id]


class ZoneListSerializer(UserCategoriesMixin, SharingMixin, serializers.ModelSerializer):
    name = serializers.CharField(max_length=100, trim_whitespace=True)

    class Meta:
        model = Zone
        fields = ["id", "name", "category", "is_owner", "owner", "member_count"]

    def create(self, validated_data):
        user = self.context["request"].user
        validated_data["user_id"] = user.id
        instance = super().create(validated_data)
        # 기본 카테고리는 처음 한 번만. 장소를 더 만들어도 복제하지 않는다.
        if not Category.objects.filter(user=user).exists():
            Category.objects.bulk_create([Category(user=user, keyword=keyword) for keyword in DEFAULT_CATEGORIES])
        return instance


class ZoneDashboardSerializer(UserCategoriesMixin, SharingMixin, serializers.ModelSerializer):
    restaurant_count = serializers.IntegerField(read_only=True)
    review_count = serializers.IntegerField(read_only=True)
    monthly_visited_count = serializers.IntegerField(read_only=True)
    delicious_restaurants = serializers.SerializerMethodField(read_only=True)
    recent_restaurants = serializers.SerializerMethodField(read_only=True)
    forgotten_restaurants = serializers.SerializerMethodField(read_only=True)
    # [{"month": "2026-05", "count": 3}, ...] 오래된 달부터
    monthly_visits = serializers.ListField(read_only=True)

    class Meta:
        model = Zone
        fields = ["id", "name", "category", "is_owner", "owner", "member_count", "restaurant_count", "review_count", "monthly_visited_count",
                  "delicious_restaurants", "recent_restaurants", "forgotten_restaurants", "monthly_visits"]

    def create(self, validated_data):
        validated_data["user_id"] = self.context["request"].user.id
        return super().create(validated_data)

    # 목록은 뷰(ZoneDashboardAPIView)가 계산해 붙여 둔다
    def get_delicious_restaurants(self, value):
        return RestaurantListSerializer(value.delicious_restaurants, many=True).data

    def get_recent_restaurants(self, value):
        return RestaurantListSerializer(value.recently_ordered_restaurants, many=True).data

    def get_forgotten_restaurants(self, value):
        return RestaurantListSerializer(value.forgotten_restaurants, many=True).data
