from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F, Q
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods

from config.utils import api_login_required, json_error, parse_json
from practice.models import LANG_CHOICES, TextSample

from .models import (
    MAX_PLAYERS,
    MIN_PLAYERS_TO_START,
    RACE_COUNTDOWN_SECONDS,
    FINISH_GRACE_SECONDS,
    RACE_TIME_LIMIT_SECONDS,
    Race,
    RaceParticipant,
)
from .realtime import apply_progress, broadcast_deleted, broadcast_state

VALID_LANGS = {code for code, _ in LANG_CHOICES}


def race_card(race):
    return {
        "code": race.code,
        "name": race.name,
        "lang": race.lang,
        "category": race.text.category,
        "host": race.host.username if race.host else None,
        "players": race.participants.count(),
        "max_players": race.max_players,
        "status": race.status,
        "is_full": race.is_full,
        "created_at": race.created_at.isoformat(),
    }


def participant_payload(p, total, user_id=None):
    return {
        "username": p.user.username,
        "correct": p.correct,
        "errors": p.errors,
        "total": total,
        "finished": p.finished_at is not None,
        "position": p.position,
        "wpm": p.wpm,
        "accuracy": p.accuracy,
        "is_me": user_id is not None and p.user_id == user_id,
    }


def race_state(race, user, now):
    """Poyga holati. user=None bo'lsa — hamma uchun bir xil (WebSocket orqali yuboriladi)."""
    participants = list(race.participants.select_related("user"))
    total = len(race.text.body)
    user_id = user.id if user is not None and user.is_authenticated else None
    return {
        "code": race.code,
        "name": race.name,
        "status": race.status,
        "lang": race.lang,
        "category": race.text.category,
        "title": race.text.title,
        "text": race.text.body,
        "total_chars": total,
        "max_players": race.max_players,
        "host": race.host.username if race.host else None,
        "is_host": user_id is not None and race.host_id == user_id,
        "is_member": any(p.user_id == user_id for p in participants),
        "server_time": now.isoformat(),
        "started_at": race.started_at.isoformat() if race.started_at else None,
        "countdown_seconds": RACE_COUNTDOWN_SECONDS,
        "time_limit": RACE_TIME_LIMIT_SECONDS,
        "finish_grace": FINISH_GRACE_SECONDS,
        # Kimdir marraga yetgan bo'lsa — poyga tugaydigan aniq vaqt (aks holda umumiy chegara)
        "ends_at": race.deadline(participants).isoformat() if race.started_at else None,
        "min_players": MIN_PLAYERS_TO_START,
        "participants": [
            participant_payload(p, total, user_id)
            for p in participants
        ],
    }


def get_race(code):
    return Race.objects.select_related("text", "host").filter(code=code.upper()).first()


def leave_other_waiting_races(user):
    """Foydalanuvchi bir vaqtda faqat bitta kutish xonasida tura oladi."""
    waiting = RaceParticipant.objects.filter(user=user, race__status="waiting")
    for participant in waiting.select_related("race"):
        remove_participant(participant)


def remove_participant(participant):
    race = participant.race
    participant.delete()
    remaining = race.participants.order_by("joined_at")
    if not remaining.exists():
        code = race.code
        race.delete()
        broadcast_deleted(code)
        return
    if race.host_id == participant.user_id:
        race.host = remaining.first().user
        race.save(update_fields=["host"])
    broadcast_state(race)


@require_http_methods(["GET", "POST"])
def races_api(request):
    if request.method == "GET":
        # Ro'yxat hammaga ko'rinadi: boshlanmagan va to'lmagan poygalar (istalgan kishi qo'shila oladi),
        # hamda foydalanuvchining o'zi qatnashayotgan poygalar.
        now = timezone.now()
        open_races = (
            Race.objects.filter(status="waiting")
            .annotate(players=Count("participants"))
            .filter(players__lt=F("max_players"))
            .select_related("text", "host")
            .order_by("-created_at")[:50]
        )
        cards = [race_card(r) for r in open_races]
        if request.user.is_authenticated:
            recent_start = now - timedelta(seconds=RACE_TIME_LIMIT_SECONDS + RACE_COUNTDOWN_SECONDS)
            mine = (
                Race.objects.filter(participants__user=request.user)
                .filter(Q(status="waiting") | Q(status="running", started_at__gte=recent_start))
                .select_related("text", "host")
                .order_by("-created_at")[:10]
            )
            mine_codes = set()
            mine_cards = []
            for r in mine:
                mine_codes.add(r.code)
                mine_cards.append({**race_card(r), "is_mine": True})
            cards = mine_cards + [c for c in cards if c["code"] not in mine_codes]
        return JsonResponse({"races": cards})

    if not request.user.is_authenticated:
        return json_error("login_required", status=401)

    data = parse_json(request)
    if data is None:
        return json_error("bad_request")

    lang = str(data.get("lang", "uz"))
    category = str(data.get("category", "any"))
    name = " ".join(str(data.get("name", "")).split())[:60]
    try:
        max_players = int(data.get("max_players", 4))
    except (TypeError, ValueError):
        return json_error("bad_request")

    if lang not in VALID_LANGS or not (2 <= max_players <= MAX_PLAYERS):
        return json_error("bad_request")

    texts = TextSample.objects.filter(lang=lang)
    if category != "any":
        texts = texts.filter(category=category)
    text = texts.order_by("?").first()
    if text is None:
        return json_error("no_text", status=404)

    with transaction.atomic():
        leave_other_waiting_races(request.user)
        race = Race.objects.create(
            host=request.user,
            lang=lang,
            text=text,
            max_players=max_players,
            name=name,
        )
        RaceParticipant.objects.create(race=race, user=request.user)

    return JsonResponse(race_state(race, request.user, timezone.now()), status=201)


@require_GET
@api_login_required
def race_detail_api(request, code):
    race = get_race(code)
    if race is None:
        return json_error("race_not_found", status=404)
    now = timezone.now()
    was_running = race.status == "running"
    race.settle(now)
    if was_running and race.status == "finished":
        broadcast_state(race, now)
    return JsonResponse(race_state(race, request.user, now))


@require_http_methods(["POST"])
@api_login_required
def race_join_api(request, code):
    race = get_race(code)
    if race is None:
        return json_error("race_not_found", status=404)
    if race.status != "waiting":
        return json_error("race_started", status=409)

    with transaction.atomic():
        if not race.participants.filter(user=request.user).exists():
            if race.is_full:
                return json_error("race_full", status=409)
            leave_other_waiting_races(request.user)
            RaceParticipant.objects.create(race=race, user=request.user)
            transaction.on_commit(lambda: broadcast_state(race))

    return JsonResponse(race_state(race, request.user, timezone.now()))


@require_http_methods(["POST"])
@api_login_required
def race_leave_api(request, code):
    race = get_race(code)
    if race is None:
        return json_error("race_not_found", status=404)
    if race.status != "waiting":
        return json_error("race_started", status=409)

    participant = race.participants.filter(user=request.user).first()
    if participant:
        remove_participant(participant)
    return JsonResponse({"ok": True})


@require_http_methods(["POST"])
@api_login_required
def race_start_api(request, code):
    race = get_race(code)
    if race is None:
        return json_error("race_not_found", status=404)
    if race.host_id != request.user.id:
        return json_error("not_host", status=403)
    if race.status != "waiting":
        return json_error("race_started", status=409)
    if race.participants.count() < MIN_PLAYERS_TO_START:
        return json_error("not_enough_players", status=409)

    now = timezone.now()
    race.status = "running"
    race.started_at = now + timedelta(seconds=RACE_COUNTDOWN_SECONDS)
    race.save(update_fields=["status", "started_at"])
    broadcast_state(race, now)
    return JsonResponse(race_state(race, request.user, now))


@require_http_methods(["POST"])
@api_login_required
def race_progress_api(request, code):
    race = get_race(code)
    if race is None:
        return json_error("race_not_found", status=404)

    data = parse_json(request)
    if data is None:
        return json_error("bad_request")
    try:
        correct = int(data.get("correct", 0))
        errors = int(data.get("errors", 0))
    except (TypeError, ValueError):
        return json_error("bad_request")
    if correct < 0 or errors < 0:
        return json_error("bad_request")

    participant = race.participants.filter(user=request.user).first()
    if participant is None:
        return json_error("not_member", status=403)

    now = timezone.now()
    result = apply_progress(race, participant, correct, errors, now)
    if result == "not_started":
        return json_error("not_started", status=409)
    return JsonResponse(race_state(race, request.user, now))
