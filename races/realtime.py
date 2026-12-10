"""
Poyga holatini WebSocket orqali hammaga yetkazish.

REST API va WebSocket consumer shu funksiyalardan foydalanadi. Kanal qatlami
ishlamasa ham (masalan Redis o'chib qolsa) API ishlashda davom etadi —
mijozlar polling orqali holatni oladi.
"""
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone

from .models import MAX_CHARS_PER_SECOND

logger = logging.getLogger(__name__)


def group_name(code):
    return f"race_{code.upper()}"


def _send(code, message):
    layer = get_channel_layer()
    if layer is None:
        return
    try:
        async_to_sync(layer.group_send)(group_name(code), message)
    except Exception:  # noqa: BLE001 — efir xatosi API javobini buzmasligi kerak
        logger.exception("race broadcast failed for %s", code)


def broadcast_state(race, now=None):
    from .api import race_state

    now = now or timezone.now()
    _send(race.code, {"type": "race.state", "state": race_state(race, None, now)})


def broadcast_progress(race, participant):
    from .api import participant_payload

    _send(
        race.code,
        {
            "type": "race.progress",
            "player": participant_payload(participant, len(race.text.body)),
        },
    )


def broadcast_deleted(code):
    _send(code, {"type": "race.deleted"})


def apply_progress(race, participant, correct, errors, now):
    """
    O'yinchi progressini yozadi. Natija: "not_started", "closed" yoki "ok".
    Holat o'zgarganda (finish, poyga tugashi) hammaga to'liq holat, aks holda
    faqat shu o'yinchi progressi yuboriladi.
    """
    race.settle(now)
    if race.status != "running":
        return "closed"
    if now < race.started_at:
        return "not_started"

    # Aldashga qarshi: o'tgan vaqtga nisbatan imkonsiz tezlikni kesamiz.
    elapsed = max((now - race.started_at).total_seconds(), 0)
    correct = min(correct, int(elapsed * MAX_CHARS_PER_SECOND) + 1)

    was_finished = participant.finished_at is not None
    participant.record_progress(correct, errors, now)
    race.settle(now)

    if race.status != "running" or (participant.finished_at is not None and not was_finished):
        broadcast_state(race, now)
    else:
        broadcast_progress(race, participant)
    return "ok"
