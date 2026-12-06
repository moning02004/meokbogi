"""meokbogi_api URL Configuration

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/4.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.contrib import admin
from django.http import HttpResponse
from django.urls import include, path, re_path
from django.views.static import serve


def media(request, path):
    # 리뷰 사진. 파일은 한 번 저장하면 바뀌지 않으므로(고치면 새 이름) 브라우저가 1년 동안 다시 묻지 않게 한다.
    # 운영에서도 Django가 직접 내준다. 사진이 많아지면 앞단(nginx·CDN)에서 MEDIA_ROOT를 바로 내주면 된다.
    response = serve(request, path, document_root=settings.MEDIA_ROOT)
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    return response


def healthz(request):
    # 쿠버네티스 probe 용. DB를 건드리지 않고, 요청 한도에도 잡히지 않는다.
    return HttpResponse("ok", content_type="text/plain")


urlpatterns = [
    path("healthz", healthz),
    re_path(r"^media/(?P<path>.+)$", media),
    path('', include("apps.urls")),
    path('admin/', admin.site.urls),
    path("api-auth/", include("rest_framework.urls"))

]
