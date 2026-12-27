from django.conf import settings
from django.contrib.auth.models import User
from rest_framework.decorators import api_view, permission_classes
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.auth.serializers import (
    ChangePasswordSerializer,
    ObtainTokenSerializer,
    RefreshTokenSerializer,
    UserInfoSerializer,
)
from apps.restaurant.models import Restaurant, RestaurantReview
from apps.zone.access import zone_ids, zones_for


@api_view(['GET'])
@permission_classes([AllowAny])
def exists_user(request):
    return Response({"exists": User.objects.all().exists()})


def _with_refresh_cookie(response: Response) -> Response:
    response.data["access_token"] = response.data.pop("access")
    refresh = response.data.pop("refresh", None)
    if refresh is not None:
        max_age = int(api_settings.REFRESH_TOKEN_LIFETIME.total_seconds())
        response.set_cookie(key=settings.REFRESH_COOKIE_NAME, value=refresh, max_age=max_age, httponly=True,
                            samesite=settings.REFRESH_COOKIE_SAMESITE, secure=settings.REFRESH_COOKIE_SECURE)
    return response


class ObtainTokenAPIView(TokenObtainPairView):
    serializer_class = ObtainTokenSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request: Request, *args, **kwargs) -> Response:
        return _with_refresh_cookie(super().post(request, *args, **kwargs))


class RefreshTokenAPIView(TokenRefreshView):
    serializer_class = RefreshTokenSerializer

    def post(self, request: Request, *args, **kwargs) -> Response:
        response = super().post(request, *args, **kwargs)
        return _with_refresh_cookie(response)


class LogoutAPIView(APIView):
    # 액세스 토큰이 이미 만료된 상태에서도 로그아웃(=refresh 토큰 무효화)이 가능해야 한다.
    permission_classes = [AllowAny]

    def delete(self, request: Request, *args, **kwargs) -> Response:
        # 쿠키만 지우면 그 값을 따로 가지고 있는 쪽은 계속 토큰을 재발급받을 수 있다
        refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if refresh:
            try:
                RefreshToken(refresh).blacklist()
            except TokenError:
                pass  # 이미 만료·무효화된 토큰이면 할 일이 없다

        response = Response(status=204)
        # 설정과 같은 속성으로 지워야 브라우저가 같은 쿠키로 인식한다
        response.delete_cookie(settings.REFRESH_COOKIE_NAME, samesite=settings.REFRESH_COOKIE_SAMESITE)
        return response


class UserInfoAPIView(RetrieveUpdateAPIView):
    serializer_class = UserInfoSerializer

    def get_object(self):
        # 장소·음식점은 같이 쓰는 장소까지, 리뷰는 내가 쓴 것만
        user = User.objects.get(id=self.request.user.id)
        user.zone_count = zones_for(user.id).count()
        user.restaurant_count = Restaurant.objects.filter(zone_id__in=zone_ids(user.id)).count()
        user.review_count = RestaurantReview.objects.filter(user_id=user.id).count()
        return user


class ChangePasswordAPIView(APIView):
    def patch(self, request: Request, *args, **kwargs) -> Response:
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(status=204)
