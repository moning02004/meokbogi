from django.apps import AppConfig


class RestaurantConfig(AppConfig):
    name = 'apps.restaurant'

    def ready(self):
        # 사진 행이 지워지면 파일도 지우는 신호를 연결한다
        from apps.restaurant import photos  # noqa: F401
