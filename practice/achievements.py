"""
Daraja (XP) va nishonlar.

XP — umr bo'yi to'g'ri yozilgan belgilar soni. Daraja n ga yetish uchun
50·(n−1)² XP kerak: 2-daraja 50, 5-daraja 800, 10-daraja 4050, 20-daraja 18050.
"""
from datetime import timedelta

from django.db.models import Count, Max, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from .lessons import lesson_count
from .models import Achievement, LessonProgress, TypingSession

XP_PER_LEVEL_STEP = 50

# (kalit, belgi, shart) — nomi va tavsifi frontend tarjimalarida: badge_<kalit>, badge_<kalit>_desc
BADGES = [
    ("first_text", "🎯", lambda s: s["sessions"] >= 1),
    ("texts_10", "📚", lambda s: s["sessions"] >= 10),
    ("texts_100", "🏛️", lambda s: s["sessions"] >= 100),
    ("wpm_30", "🚲", lambda s: s["best_wpm"] >= 30),
    ("wpm_50", "🚗", lambda s: s["best_wpm"] >= 50),
    ("wpm_80", "🏎️", lambda s: s["best_wpm"] >= 80),
    ("wpm_100", "🚀", lambda s: s["best_wpm"] >= 100),
    ("perfect", "💎", lambda s: s["perfect"] >= 1),
    ("first_race", "🏁", lambda s: s["races"] >= 1),
    ("race_win", "🥇", lambda s: s["race_wins"] >= 1),
    ("race_wins_10", "🏆", lambda s: s["race_wins"] >= 10),
    ("daily_first", "📅", lambda s: s["daily_days"] >= 1),
    ("daily_7", "🗓️", lambda s: s["daily_days"] >= 7),
    ("streak_7", "🔥", lambda s: s["streak"] >= 7),
    ("lessons_all", "🎓", lambda s: s["lessons_all"]),
]
BADGE_KEYS = [key for key, _, _ in BADGES]


def level_for(xp):
    level = int((xp / XP_PER_LEVEL_STEP) ** 0.5) + 1
    return {
        "level": level,
        "xp": xp,
        "level_start": XP_PER_LEVEL_STEP * (level - 1) ** 2,
        "next_level": XP_PER_LEVEL_STEP * level**2,
    }


def streak_days(user):
    """Ketma-ket necha kun mashq qilgani (bugun yoki kechadan boshlab hisoblanadi)."""
    days = list(
        TypingSession.objects.filter(user=user)
        .annotate(day=TruncDate("created_at"))
        .values_list("day", flat=True)
        .distinct()
        .order_by("-day")[:400]
    )
    if not days:
        return 0
    today = timezone.localdate()
    if days[0] < today - timedelta(days=1):
        return 0
    streak = 1
    for prev, cur in zip(days, days[1:]):
        if prev - cur == timedelta(days=1):
            streak += 1
        else:
            break
    return streak


def user_stats(user):
    sessions = TypingSession.objects.filter(user=user)
    agg = sessions.aggregate(count=Count("id"), best=Max("wpm"), xp=Sum("correct_chars"))
    lessons_done = dict(
        LessonProgress.objects.filter(user=user, completed=True)
        .values("lang")
        .annotate(n=Count("id"))
        .values_list("lang", "n")
    )
    return {
        "sessions": agg["count"] or 0,
        "best_wpm": round(agg["best"] or 0, 1),
        "xp": agg["xp"] or 0,
        "perfect": sessions.filter(accuracy__gte=100, correct_chars__gte=100).count(),
        "races": sessions.filter(mode="race").count(),
        "race_wins": user.race_participations.filter(position=1).count(),
        "daily_days": sessions.filter(mode="daily")
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .distinct()
        .count(),
        "streak": streak_days(user),
        "lessons_all": any(n >= lesson_count(lang) for lang, n in lessons_done.items()),
    }


def check_achievements(user, stats=None):
    """Yangi qo'lga kiritilgan nishonlarni saqlaydi va ularning kalitlarini qaytaradi."""
    stats = stats or user_stats(user)
    have = set(Achievement.objects.filter(user=user).values_list("key", flat=True))
    new = [key for key, _, rule in BADGES if key not in have and rule(stats)]
    Achievement.objects.bulk_create(
        [Achievement(user=user, key=key) for key in new], ignore_conflicts=True
    )
    return new


def achievements_payload(user):
    stats = user_stats(user)
    new = check_achievements(user, stats)
    earned = dict(Achievement.objects.filter(user=user).values_list("key", "earned_at"))
    return {
        **level_for(stats["xp"]),
        "stats": stats,
        "new_badges": new,
        "badges": [
            {
                "key": key,
                "icon": icon,
                "earned": key in earned,
                "earned_at": earned[key].isoformat() if key in earned else None,
            }
            for key, icon, _ in BADGES
        ],
    }
