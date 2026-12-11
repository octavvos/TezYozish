import json
import random
import re
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Count, Max
from django.http import Http404, JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from config.utils import json_error, parse_json
from practice import lessons
from practice.models import LessonProgress, TypingSession

from .models import Presence

ONLINE_SECONDS = 45  # shu vaqt ichida yangilangan brauzer online hisoblanadi
NEW_VISIT_SECONDS = 300  # bundan uzoq tanaffusdan keyin yangi tashrif boshlanadi
CLIENT_RE = re.compile(r"^[a-z0-9]{8,32}$")
LANGS = ("uz", "ru", "en")


def _device(request):
    agent = request.META.get("HTTP_USER_AGENT", "").lower()
    if "ipad" in agent or "tablet" in agent:
        return "tablet"
    if "mobi" in agent or "android" in agent:
        return "mobile"
    return "desktop"


@csrf_exempt  # sahifa yopilayotganda sendBeacon bilan ham yuboriladi; faqat holat yoziladi
@require_POST
def presence_api(request):
    data = parse_json(request)
    if data is None:
        return json_error("bad_request")
    client = str(data.get("cid", ""))
    path = str(data.get("path", "/"))[:200]
    detail = data.get("detail") or {}
    if not CLIENT_RE.match(client) or not path.startswith("/") or not isinstance(detail, dict):
        return json_error("bad_request")
    if len(json.dumps(detail)) > 600:
        detail = {}

    now = timezone.now()
    user = request.user if request.user.is_authenticated else None
    hidden = bool(data.get("hidden"))
    row = Presence.objects.filter(client=client).first()

    if data.get("leave"):
        if row:
            row.left = True
            row.typing = False
            row.save(update_fields=["left", "typing"])
        return JsonResponse({"ok": True})

    # Fondagi yorliq ochiq turgan faol yorliqning ma'lumotini bosib ketmasin
    if row and hidden and not row.hidden and not row.left and row.last_seen > now - timedelta(seconds=30):
        return JsonResponse({"ok": True})

    if row is None:
        row = Presence(client=client, started_at=now)
    elif row.left or row.last_seen < now - timedelta(seconds=NEW_VISIT_SECONDS):
        row.started_at = now
    row.user = user
    row.path = path
    row.detail = detail
    row.typing = bool(data.get("typing")) and not hidden
    row.hidden = hidden
    row.left = False
    row.device = _device(request)
    row.last_seen = now
    row.save()

    if random.random() < 0.02:  # eski mehmon yozuvlarini vaqti-vaqti bilan tozalaymiz
        Presence.objects.filter(user__isnull=True, last_seen__lt=now - timedelta(days=7)).delete()
    return JsonResponse({"ok": True})


def _admin_only(request):
    # Boshqaruv faqat superuser uchun; boshqalarga sahifa umuman yo'qdek ko'rinadi
    if not (request.user.is_authenticated and request.user.is_superuser):
        raise Http404


def panel_page(request):
    _admin_only(request)
    return render(request, "monitor/panel.html")


def _user_brief(user):
    if user is None:
        return None
    name = f"{user.first_name} {user.last_name}".strip()
    return {"id": user.id, "username": user.username, "name": name}


def _lesson_summary(done_by_lang, touched_langs):
    """Har bir til bo'yicha: nechta dars tugagan, keyingi dars va bosqich."""
    out = {}
    for lang in LANGS:
        if lang not in touched_langs:
            continue
        done = done_by_lang.get(lang, set())
        course = lessons.curriculum(lang)["lessons"]
        total = len(course)
        nxt = next((n for n in range(total) if n not in done), None)
        unit = course[nxt]["unit"] if nxt is not None else course[-1]["unit"]
        out[lang] = {
            "done": len(done),
            "total": total,
            "next": None if nxt is None else nxt + 1,
            "unit": unit + 1,
            "units": len(lessons.all_units(lang)),
        }
    return out


@require_GET
def overview_api(request):
    _admin_only(request)
    now = timezone.now()
    since = now - timedelta(seconds=ONLINE_SECONDS)
    online_rows = list(
        Presence.objects.filter(last_seen__gte=since, left=False).select_related("user").order_by("-last_seen")
    )
    online = [
        {
            "client": p.client[-6:],
            "user": _user_brief(p.user),
            "path": p.path,
            "detail": p.detail,
            "typing": p.typing,
            "hidden": p.hidden,
            "device": p.device,
            "started_at": p.started_at.isoformat(),
            "last_seen": p.last_seen.isoformat(),
        }
        for p in online_rows
    ]
    online_user_ids = {p.user_id for p in online_rows if p.user_id}

    User = get_user_model()
    users = list(User.objects.order_by("-date_joined"))
    last_seen = dict(
        Presence.objects.filter(user__isnull=False).values("user").annotate(t=Max("last_seen")).values_list("user", "t")
    )
    session_stats = {
        row["user"]: row
        for row in TypingSession.objects.values("user").annotate(n=Count("id"), best=Max("wpm"), last=Max("created_at"))
    }
    done = {}
    touched = {}
    for uid, lang, level, completed in LessonProgress.objects.values_list("user", "lang", "level", "completed"):
        touched.setdefault(uid, set()).add(lang)
        if completed:
            done.setdefault(uid, {}).setdefault(lang, set()).add(level)

    today = timezone.localdate()
    user_rows = []
    for u in users:
        stats = session_stats.get(u.id, {})
        seen = last_seen.get(u.id) or u.last_login
        user_rows.append(
            {
                **_user_brief(u),
                "is_admin": u.is_superuser,
                "date_joined": u.date_joined.isoformat(),
                "last_seen": seen.isoformat() if seen else None,
                "online": u.id in online_user_ids,
                "sessions": stats.get("n", 0),
                "best_wpm": round(stats.get("best") or 0, 1),
                "last_session": stats["last"].isoformat() if stats.get("last") else None,
                "lessons": _lesson_summary(done.get(u.id, {}), touched.get(u.id, set())),
                "_seen": seen.timestamp() if seen else 0,
            }
        )
    # Avval online bo'lganlar, keyin oxirgi kirgan vaqti bo'yicha
    user_rows.sort(key=lambda r: (not r["online"], -r.pop("_seen")))

    return JsonResponse(
        {
            "now": now.isoformat(),
            "counts": {
                "online": len(online),
                "online_users": len(online_user_ids),
                "online_guests": sum(1 for p in online_rows if not p.user_id),
                "typing": sum(1 for p in online_rows if p.typing),
                "users_total": len(users),
                "users_today": sum(1 for u in users if timezone.localdate(u.date_joined) == today),
                "sessions_today": TypingSession.objects.filter(created_at__date=today).count(),
                "visitors_today": Presence.objects.filter(last_seen__date=today).count(),
            },
            "online": online,
            "users": user_rows,
        }
    )


@require_GET
def user_detail_api(request, user_id):
    _admin_only(request)
    user = get_user_model().objects.filter(id=user_id).first()
    if user is None:
        return json_error("not_found", status=404)
    sessions = [
        {
            "mode": s.mode,
            "lang": s.lang,
            "wpm": s.wpm,
            "accuracy": s.accuracy,
            "seconds": round(s.seconds),
            "created_at": s.created_at.isoformat(),
        }
        for s in TypingSession.objects.filter(user=user)[:20]
    ]
    progress = []
    for row in LessonProgress.objects.filter(user=user).order_by("-updated_at")[:40]:
        course = lessons.curriculum(row.lang)["lessons"]
        info = course[row.level] if row.level < len(course) else {}
        progress.append(
            {
                "lang": row.lang,
                "n": row.level + 1,
                "unit": info.get("unit", 0) + 1,
                "kind": info.get("kind", ""),
                "keys": info.get("keys", ""),
                "target": info.get("target", 0),
                "completed": row.completed,
                "stars": row.stars,
                "best_wpm": row.best_wpm,
                "best_accuracy": row.best_accuracy,
                "attempts": row.attempts,
                "updated_at": row.updated_at.isoformat(),
            }
        )
    return JsonResponse({"user": _user_brief(user), "sessions": sessions, "lessons": progress})
