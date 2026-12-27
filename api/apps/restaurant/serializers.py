from django.db.models import Q
from rest_framework import serializers

from apps.restaurant.menus import get_or_create_menu, normalize_menu, tidy_menu
from apps.restaurant.models import Branch, Restaurant, RestaurantReview, ReviewPhoto
from apps.restaurant.photos import MAX_PHOTOS_PER_REVIEW
from apps.zone.models import Category


class CategoryTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "keyword"]


class BranchSerializer(serializers.ModelSerializer):
    review_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Branch
        fields = ["id", "name", "review_count"]
        read_only_fields = ["id"]


def ensure_branch_of(restaurant, branch):
    # 다른 음식점(또는 남의 음식점)의 지점을 붙이지 못하게 한다
    if branch is not None and branch.restaurant_id != restaurant.id:
        raise serializers.ValidationError({"branch": "이 음식점의 지점이 아니에요."})


class ReviewPhotoSerializer(serializers.ModelSerializer):
    # 주소는 "/media/…" 처럼 API 기준 경로로 준다. 웹은 API 주소를 앞에 붙인다.
    # (프록시 뒤에서 절대 주소를 잘못 만드는 일이 없고, 나중에 외부 저장소를 쓰면 그쪽 절대 주소가 그대로 나간다)
    image = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = ReviewPhoto
        fields = ["id", "image", "thumbnail", "width", "height"]

    def get_image(self, obj):
        return obj.image.url

    def get_thumbnail(self, obj):
        return obj.thumbnail.url


def ordered_unique(values):
    return list(dict.fromkeys(values))


class RestaurantReviewSerializer(serializers.ModelSerializer):
    # API에서는 메뉴를 글자로 주고받는다. 저장할 때 그 음식점의 Menu로 바꾼다.
    menu = serializers.CharField(source="menu_name", max_length=255, allow_blank=True, required=False, default="")
    # 지점은 id로 받는다. 비우면 지점 구분 없음.
    branch = serializers.PrimaryKeyRelatedField(queryset=Branch.objects.all(), allow_null=True, required=False)
    branch_name = serializers.CharField(read_only=True)
    photos = ReviewPhotoSerializer(many=True, read_only=True)
    # 먼저 올려 둔 사진(POST /review-photos)의 id를 보여줄 순서대로. 고칠 때 주면 그 목록이 전부가 되고
    # 빠진 사진은 지워진다. 고칠 때 안 주면 사진은 그대로다.
    photo_ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False,
                                      max_length=MAX_PHOTOS_PER_REVIEW)
    # 같이 쓰는 장소에서 누가 남긴 리뷰인지. 남의 리뷰는 고치거나 지울 수 없다 (is_mine=false)
    author = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()

    class Meta:
        model = RestaurantReview
        fields = ["id", "ordered_at", "menu", "branch", "branch_name", "content", "point", "photos", "photo_ids",
                  "author", "is_mine"]
        read_only_fields = ["id"]

    def get_author(self, obj):
        return obj.user.first_name or obj.user.username

    def get_is_mine(self, obj):
        request = self.context.get("request")
        return request is not None and obj.user_id == request.user.id

    def validate_photo_ids(self, ids):
        ids = ordered_unique(ids)
        request = self.context.get("request")
        user_id = request.user.id if request is not None else None
        # 내가 올렸고, 아직 어느 리뷰에도 안 붙었거나 이 리뷰에 붙은 사진만
        attachable = Q(review__isnull=True)
        if self.instance is not None:
            attachable |= Q(review=self.instance)
        photos = {photo.id: photo for photo in ReviewPhoto.objects.filter(attachable, user_id=user_id, id__in=ids)}
        if len(photos) != len(ids):
            raise serializers.ValidationError("사진을 찾지 못했어요. 사진을 다시 골라주세요.")
        return [photos[photo_id] for photo_id in ids]

    def attach_photos(self, review, photos):
        for position, photo in enumerate(photos):
            photo.review = review
            photo.position = position
        ReviewPhoto.objects.bulk_update(photos, ["review", "position"])
        # 목록에서 뺀 사진은 지운다 (post_delete 신호가 파일도 지운다)
        for removed in review.photos.exclude(id__in=[photo.id for photo in photos]):
            removed.delete()
        # 응답에 새 사진 목록이 나가게 prefetch 해 둔 것을 버린다
        getattr(review, "_prefetched_objects_cache", {}).pop("photos", None)

    def create(self, validated_data):
        ensure_branch_of(validated_data["restaurant"], validated_data.get("branch"))
        photos = validated_data.pop("photo_ids", None)
        name = validated_data.pop("menu_name", "")
        validated_data["menu"] = get_or_create_menu(validated_data["restaurant"], name)
        review = super().create(validated_data)
        if photos:
            self.attach_photos(review, photos)
        return review

    def update(self, instance, validated_data):
        photos = validated_data.pop("photo_ids", None)
        if "branch" in validated_data:
            ensure_branch_of(instance.restaurant, validated_data["branch"])
        if "menu_name" in validated_data:
            name = tidy_menu(validated_data.pop("menu_name"))
            current = instance.menu
            if (current is not None and name and normalize_menu(name) == current.name_key
                    and current.reviews.exclude(pk=instance.pk).count() == 0):
                # 이 리뷰만 쓰는 메뉴의 띄어쓰기를 고친 것이면 메뉴 이름 자체를 고친다
                current.name = name
                current.save(update_fields=["name"])
                validated_data["menu"] = current
            else:
                validated_data["menu"] = get_or_create_menu(instance.restaurant, name)
        review = super().update(instance, validated_data)
        if photos is not None:
            self.attach_photos(review, photos)
        return review


class CategoryIdsMixin(serializers.Serializer):
    """음식점에 붙일 카테고리 id 목록. 그 장소 주인의 카테고리만, 하나 이상.

    같이 쓰는 장소에서는 구성원도 주인의 카테고리를 쓴다. 장소는 등록할 때 context["zone"], 고칠 때 음식점의 장소.
    """
    category_ids = serializers.PrimaryKeyRelatedField(source="categories", many=True, write_only=True,
                                                      queryset=Category.objects.all(), allow_empty=False)

    def validate_category_ids(self, categories):
        zone = self.context.get("zone") or getattr(self.instance, "zone", None)
        if zone is None or any(category.user_id != zone.user_id for category in categories):
            raise serializers.ValidationError("이 장소의 카테고리만 붙일 수 있어요.")
        return categories


class RestaurantListSerializer(CategoryIdsMixin, serializers.ModelSerializer):
    description = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    categories = CategoryTagSerializer(many=True, read_only=True)
    review_avg = serializers.FloatField(read_only=True)
    review_count = serializers.IntegerField(read_only=True)
    latest_ordered_at = serializers.DateField(read_only=True)
    ordered_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Restaurant
        fields = ["id", "name", "description", "address", "categories", "category_ids",
                  "latest_ordered_at", "review_avg", "review_count", "ordered_count"]
        read_only_fields = ["id"]


class RestaurantWithZoneSerializer(RestaurantListSerializer):
    """장소를 가리지 않는 목록용. 어느 장소의 음식점인지 이름을 붙인다."""
    zone = serializers.CharField(source="zone.name", read_only=True)

    class Meta(RestaurantListSerializer.Meta):
        fields = RestaurantListSerializer.Meta.fields + ["zone"]


class RestaurantInfoSerializer(CategoryIdsMixin, serializers.ModelSerializer):
    categories = CategoryTagSerializer(many=True, read_only=True)
    latest_ordered_at = serializers.DateField(read_only=True)
    ordered_count = serializers.IntegerField(read_only=True)
    review_avg = serializers.FloatField(read_only=True)
    menu_summaries = serializers.SerializerMethodField()
    review_count = serializers.IntegerField(read_only=True)
    branches = serializers.SerializerMethodField()
    menus = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = ["id", "name", "description", "address", "categories", "category_ids",
                  "latest_ordered_at", "ordered_count", "review_avg", "menu_summaries", "review_count", "branches",
                  "menus"]

    def get_menus(self, obj):
        """브랜드의 모든 메뉴(지점 거르기와 상관없이). 리뷰 시트에서 고를 메뉴 목록으로 쓴다."""
        counts = {}
        for review in obj.review_set.all():
            if review.menu_id:
                counts[review.menu_name] = counts.get(review.menu_name, 0) + 1
        return [{"menu": name, "review_count": count}
                for name, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))]

    def get_branches(self, obj):
        counts = {}
        for review in obj.review_set.all():
            counts[review.branch_id] = counts.get(review.branch_id, 0) + 1
        return [{"id": branch.id, "name": branch.name, "review_count": counts.get(branch.id, 0)}
                for branch in sorted(obj.branches.all(), key=lambda b: b.id)]

    def _branch_filter(self):
        """?branch=<id> 면 그 지점, ?branch=none 이면 지점 없이 남긴 리뷰만, 없으면 전체."""
        request = self.context.get("request")
        value = request.query_params.get("branch") if request is not None else None
        if value == "none":
            return lambda review: review.branch_id is None
        if value and value.isdigit():
            return lambda review: review.branch_id == int(value)
        return lambda review: True

    def get_menu_summaries(self, obj):
        """메뉴별 리뷰 수·평균 만족도·가장 최근 만족도. 리뷰는 최신순으로 prefetch되어 있어 추가 쿼리가 없다."""
        groups = {}
        in_branch = self._branch_filter()
        for review in obj.review_set.all():
            if not in_branch(review):
                continue
            name = review.menu_name
            group = groups.setdefault(name, {"menu": name, "points": [], "last": None})
            group["points"].append(review.point)
            if group["last"] is None or (review.ordered_at, review.id) > (group["last"].ordered_at, group["last"].id):
                group["last"] = review

        summaries = [{
            "menu": group["menu"],
            "review_avg": sum(group["points"]) / len(group["points"]),
            "review_count": len(group["points"]),
            "last_point": group["last"].point,
            "last_ordered_at": group["last"].ordered_at,
            # "또 먹었어요"에서 지난번 지점을 미리 골라 두려고 쓴다
            "last_branch": group["last"].branch_id,
        } for group in groups.values()]
        summaries.sort(key=lambda summary: (-summary["review_count"], summary["menu"]))
        return summaries
