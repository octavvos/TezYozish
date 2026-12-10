"""Kunlik musobaqa: bugungi matn, mening natijam va kunlik reyting."""
import hashlib
from datetime import timedelta

from django.db import IntegrityError
from django.db.models import Count, Max, Min
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET

from config.utils import json_error

from .models import LANG_CHOICES, DailyChallenge, TextSample, TypingSession

VALID_LANGS = {code for code, _ in LANG_CHOICES}
ROW_LIMIT = 50


def challenge_for(day, lang, create=True):
    """Shu kun va til uchun musobaqa. Matn sanadan aniqlanadi, shuning uchun hamma bir xilini oladi."""
    challenge = DailyChallenge.objects.select_related("text").filter(date=day, lang=lang).first()
    if challenge or not create:
        return challenge

    ids = list(TextSample.objects.filter(lang=lang).order_by("id").values_list("id", flat=True))
    if not ids:
        return None
    # Kechagi matn takrorlanmasin
    yesterday = DailyChallenge.objects.filter(date=day - timedelta(days=1), lang=lang).first()
    seed = int(hashlib.sha256(f"{day.isoformat()}-{lang}".encode()).hexdigest(), 16)
    text_id = ids[seed % len(ids)]
    if yesterday and yesterday.text_id == text_id and len(ids) > 1:
        text_id = ids[(seed + 1) % len(ids)]
    try:
        return DailyChallenge.objects.create(date=day, lang=lang, text_id=text_id)
    except IntegrityError:  # boshqa so'rov bir vaqtda yaratib ulgurdi
        return DailyChallenge.objects.select_related("text").get(date=day, lang=lang)


def day_bounds(day):
    tz = timezone.get_current_timezone()
    start = timezone.make_aware(timezone.datetime.combine(day, timezone.datetime.min.time()), tz)
    return start, start + timedelta(days=1)


def ranking(challenge, my_id=None, limit=ROW_LIMIT):
    start, end = day_bounds(challenge.date)
    rows = (
        TypingSession.objects.filter(
            mode="daily", text_id=challenge.text_id, lang=challenge.lang, created_at__gte=start, created_at__lt=end
        )
        .order_by()
        .values("user_id", "user__username")
        .annotate(best_wpm=Max("wpm"), best_acc=Max("accuracy"), attempts=Count("id"), first=Min("created_at"))
        .order_by("-best_wpm", "first")[:limit]
    )
    return [
        {
            "rank": rank,
            "username": row["user__username"],
            "best_wpm": round(row["best_wpm"], 1),
            "accuracy": round(row["best_acc"] or 0, 1),
            "attempts": row["attempts"],
            "is_me": row["user_id"] == my_id,
        }
        for rank, row in enumerate(rows, start=1)
    ]


@require_GET
def daily_api(request):
    lang = request.GET.get("lang", "uz")
    if lang not in VALID_LANGS:
        return json_error("bad_request")

    today = timezone.localdate()
    challenge = challenge_for(today, lang)
    if challenge is None:
        return json_error("no_text", status=404)

    my_id = request.user.id if request.user.is_authenticated else None
    rows = ranking(challenge, my_id)
    me = next((r for r in rows if r["is_me"]), None)
    if my_id and me is None:
        # Top 50 dan tashqarida bo'lsa ham o'z o'rnimni ko'rsataman
        full = ranking(challenge, my_id, limit=None)
        me = next((r for r in full if r["is_me"]), None)

    yesterday = challenge_for(today - timedelta(days=1), lang, create=False)
    now = timezone.localtime()
    seconds_left = int((day_bounds(today)[1] - now).total_seconds())

    return JsonResponse(
        {
            "date": today.isoformat(),
            "seconds_left": max(seconds_left, 0),
            "text": {
                "id": challenge.text.id,
                "lang": challenge.text.lang,
                "category": challenge.text.category,
                "title": challenge.text.title,
                "body": challenge.text.body,
            },
            "rows": rows,
            "me": me,
            "yesterday": {
                "date": yesterday.date.isoformat(),
                "title": yesterday.text.title,
                "winners": ranking(yesterday, my_id, limit=3),
            }
            if yesterday
            else None,
        }
    )
