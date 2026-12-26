from django.contrib.auth.models import User
from django.db import models


class OidcIdentity(models.Model):
    """통합 로그인(OIDC) 계정 ↔ 먹보기 사용자. IdP 의 (issuer, sub) 는 바뀌지 않는 그 사람의 번호다."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="oidc_identities")
    issuer = models.CharField(max_length=300)
    subject = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    last_login_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["issuer", "subject"], name="uq_oidc_issuer_subject")]

    def __str__(self):
        return f"{self.user.username} ← {self.issuer} {self.subject}"
