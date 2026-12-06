import os

from .base import *  # noqa: F401,F403
from .database import database_from_env

DEBUG = True

# DATABASE_URL=postgres://… 로 바로 줄 수도 있다 (settings/database.py)
DATABASES = {"default": database_from_env(lambda name: os.environ[name])}

# 로컬 개발 중 3000번 포트가 사용 중이면 Next.js가 자동으로 다른 포트를 쓰므로
# 로컬 환경에서는 localhost의 다른 포트에서의 요청도 허용한다.
CORS_ALLOWED_ORIGIN_REGEXES = [
    r"^http://localhost:\d+$",
    r"^http://127\.0\.0\.1:\d+$",
]