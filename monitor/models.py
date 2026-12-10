from django.conf import settings
from django.db import models


class Presence(models.Model):
    """Saytdagi har bir brauzer (mehmon yoki foydalanuvchi): hozir qayerda va nima qilmoqda.

    Sahifa har 15 soniyada yangilab turadi; so'nggi ONLINE_SECONDS ichida kelgan bo'lsa online."""

    client = models.CharField(max_length=40, unique=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name="presences"
    )
    path = models.CharField(max_length=200, default="/")
    detail = models.JSONField(default=dict, blank=True)
    typing = models.BooleanField(default=False)
    hidden = models.BooleanField(default=False)
    left = models.BooleanField(default=False)
    device = models.CharField(max_length=10, default="desktop")
    started_at = models.DateTimeField()
    last_seen = models.DateTimeField(db_index=True)

    class Meta:
        ordering = ["-last_seen"]

    def __str__(self):
        return f"{self.user or 'guest'} {self.path}"
