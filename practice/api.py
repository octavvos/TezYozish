from django.db.models import Avg, Count, Max
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods

from config.utils import api_login_required, json_error, parse_json

from . import lessons
from .achievements import achievements_payload, check_achievements
from .daily import challenge_for
from .models import CATEGORY_CHOICES, LANG_CHOICES, LessonProgress, TextSample, TypingSession, calculate_metrics

# 300 so'z/daqiqadan tez yozish inson uchun imkonsiz — bunday natija saqlanmaydi.
MAX_WPM = 300

VALID_LANGS = {code for code, _ in LANG_CHOICES}
VALID_CATEGORIES = {code for code, _ in CATEGORY_CHOICES}


def text_payload(text):
    return {
        "id": text.id,
        "lang": text.lang,
        "category": text.category,
        "title": text.title,
        "body": text.body,
    }


def session_payload(session):
    return {
        "id": session.id,
        "mode": session.mode,
        "lang": session.lang,
        "title": session.text.title if session.text else "",
        "correct_chars": session.correct_chars,
        "errors": session.errors,
        "total_chars": session.total_chars,
        "seconds": round(session.seconds, 1),
        "wpm": session.wpm,
        "accuracy": session.accuracy,
        "created_at": session.created_at.isoformat(),
    }


@require_GET
def random_text_api(request):
    lang = request.GET.get("lang", "uz")
    category = request.GET.get("category", "any")
    if lang not in VALID_LANGS:
        return json_error("bad_request")

    texts = TextSample.objects.filter(lang=lang)
    if category != "any":
        if category not in VALID_CATEGORIES:
            return json_error("bad_request")
        texts = texts.filter(category=category)

    text = texts.order_by("?").first()
    if text is None:
        return json_error("no_text", status=404)
    return JsonResponse(text_payload(text))


@require_http_methods(["GET", "POST"])
@api_login_required
def sessions_api(request):
    if request.method == "GET":
        return history_response(request)

    data = parse_json(request)
    if data is None:
        return json_error("bad_request")

    try:
        text = TextSample.objects.get(pk=int(data.get("text_id", 0)))
        correct = int(data.get("correct_chars", -1))
        errors = int(data.get("errors", -1))
        seconds = float(data.get("seconds", 0))
    except (TypeError, ValueError, TextSample.DoesNotExist):
        return json_error("bad_request")

    mode = str(data.get("mode", "solo"))
    if mode not in ("solo", "daily"):
        return json_error("bad_request")
    if mode == "daily":
        challenge = challenge_for(timezone.localdate(), text.lang)
        if challenge is None or challenge.text_id != text.id:
            return json_error("daily_expired", status=409)

    total = len(text.body)
    if not (0 <= correct <= total) or errors < 0 or not (0 < seconds <= 3600):
        return json_error("bad_request")

    wpm, accuracy = calculate_metrics(correct, errors, seconds)
    if wpm > MAX_WPM:
        return json_error("too_fast")
    session = TypingSession.objects.create(
        user=request.user,
        text=text,
        mode=mode,
        lang=text.lang,
        correct_chars=correct,
        errors=errors,
        total_chars=total,
        seconds=seconds,
        wpm=wpm,
        accuracy=accuracy,
    )
    payload = session_payload(session)
    payload["new_badges"] = check_achievements(request.user)
    return JsonResponse(payload, status=201)


@require_GET
@api_login_required
def achievements_api(request):
    return JsonResponse(achievements_payload(request.user))


def history_response(request):
    sessions = TypingSession.objects.filter(user=request.user).select_related("text")
    stats = sessions.aggregate(
        count=Count("id"),
        best_wpm=Max("wpm"),
        avg_wpm=Avg("wpm"),
        avg_accuracy=Avg("accuracy"),
    )
    return JsonResponse(
        {
            "summary": {
                "count": stats["count"],
                "best_wpm": round(stats["best_wpm"] or 0, 1),
                "avg_wpm": round(stats["avg_wpm"] or 0, 1),
                "avg_accuracy": round(stats["avg_accuracy"] or 0, 1),
            },
            "sessions": [session_payload(s) for s in sessions[:100]],
        }
    )


def progress_payload(row):
    return {
        "completed": row.completed,
        "stars": row.stars,
        "best_wpm": round(row.best_wpm, 1),
        "best_accuracy": round(row.best_accuracy, 1),
        "attempts": row.attempts,
    }


@require_GET
def lessons_api(request):
    """Tanlangan til uchun darslar ro'yxati va (tizimga kirgan bo'lsa) foydalanuvchi natijalari."""
    lang = request.GET.get("lang", "uz")
    if lang not in VALID_LANGS:
        return json_error("bad_request")
    data = lessons.curriculum(lang)
    progress = {}
    if request.user.is_authenticated:
        for row in LessonProgress.objects.filter(user=request.user, lang=lang):
            progress[str(row.level)] = progress_payload(row)
    data["progress"] = progress
    return JsonResponse(data)


@require_GET
def lesson_text_api(request):
    lang = request.GET.get("lang", "uz")
    try:
        n = int(request.GET.get("n", -1))
    except ValueError:
        return json_error("bad_request")
    if lang not in VALID_LANGS or not (0 <= n < lessons.lesson_count(lang)):
        return json_error("bad_request")
    return JsonResponse({"lang": lang, "n": n, "text": lessons.lesson_text(lang, n)})


@require_http_methods(["POST"])
@api_login_required
def lesson_progress_api(request):
    """Dars natijasini saqlaydi. Tezlik, aniqlik va o'tish sharti serverda hisoblanadi."""
    data = parse_json(request)
    if data is None:
        return json_error("bad_request")

    try:
        lang = str(data.get("lang", ""))
        n = int(data.get("n", -1))
    except (TypeError, ValueError):
        return json_error("bad_request")
    if lang not in VALID_LANGS or not (0 <= n < lessons.lesson_count(lang)):
        return json_error("bad_request")

    if n > 0 and not LessonProgress.objects.filter(
        user=request.user, lang=lang, level=n - 1, completed=True
    ).exists():
        return json_error("lesson_locked", status=403)

    kind = lessons.lesson_kind(lang, n)
    target = lessons.target_wpm(lang, n)
    wpm = accuracy = 0
    try:
        if kind == "intro":
            # Ko'rsatma oxirigacha ko'rilsa — o'tilgan hisoblanadi (yulduzsiz)
            if data.get("watched") is not True:
                return json_error("bad_request")
            stars, passed = 0, True
        elif kind == "game":
            caught = int(data.get("caught", -1))
            total = int(data.get("total", -1))
            errors = int(data.get("errors", -1))
            if total != lessons.GAME_ITEMS or not (0 <= caught <= total) or not (0 <= errors <= 2000):
                return json_error("bad_request")
            stars = lessons.game_stars(caught, total, errors)
            passed = stars > 0
            accuracy = round(caught * 100 / total, 1)
        else:
            chars = int(data.get("chars", -1))
            errors = int(data.get("errors", -1))
            seconds = float(data.get("seconds", 0))
            if not (10 <= chars <= 400) or not (0 <= errors <= 2000) or not (1 <= seconds <= 3600):
                return json_error("bad_request")
            wpm = round(chars / 5 / (seconds / 60), 1)
            if wpm > MAX_WPM:
                return json_error("too_fast")
            accuracy = round(chars * 100 / (chars + errors), 1)
            stars = lessons.lesson_stars(lang, n, wpm, accuracy)
            passed = stars > 0
    except (TypeError, ValueError):
        return json_error("bad_request")

    row, _ = LessonProgress.objects.get_or_create(user=request.user, lang=lang, level=n)
    row.attempts += 1
    row.completed = row.completed or passed
    row.stars = max(row.stars, stars)
    if wpm > row.best_wpm:
        row.best_wpm = wpm
    row.best_accuracy = max(row.best_accuracy, accuracy)
    row.save()

    return JsonResponse(
        {
            "n": n,
            "wpm": wpm,
            "accuracy": accuracy,
            "target": target,
            "stars": stars,
            "passed": passed,
            "progress": progress_payload(row),
            "new_badges": check_achievements(request.user),
        }
    )
