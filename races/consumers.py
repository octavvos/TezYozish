"""Poyga xonasi uchun WebSocket: holatni real vaqtda yuboradi va progressni qabul qiladi."""
from channels.generic.websocket import JsonWebsocketConsumer
from asgiref.sync import async_to_sync
from django.utils import timezone

from .api import get_race, race_state
from .realtime import apply_progress, group_name


class RaceConsumer(JsonWebsocketConsumer):
    def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            self.close(code=4401)
            return
        self.code = self.scope["url_route"]["kwargs"]["code"].upper()
        race = get_race(self.code)
        if race is None:
            self.close(code=4404)
            return
        self.group = group_name(self.code)
        async_to_sync(self.channel_layer.group_add)(self.group, self.channel_name)
        self.accept()
        self.send_json({"type": "state", "state": race_state(race, None, timezone.now())})

    def disconnect(self, code):
        if getattr(self, "group", None):
            async_to_sync(self.channel_layer.group_discard)(self.group, self.channel_name)

    def receive_json(self, content, **kwargs):
        kind = content.get("type")
        if kind == "ping":
            self.send_json({"type": "pong"})
            return
        if kind != "progress":
            return
        try:
            correct = int(content.get("correct", 0))
            errors = int(content.get("errors", 0))
        except (TypeError, ValueError):
            return
        if correct < 0 or errors < 0:
            return

        race = get_race(self.code)
        if race is None:
            return
        participant = race.participants.filter(user=self.scope["user"]).first()
        if participant is None:
            return
        apply_progress(race, participant, correct, errors, timezone.now())

    # Guruh xabarlari
    def race_state(self, event):
        self.send_json({"type": "state", "state": event["state"]})

    def race_progress(self, event):
        self.send_json({"type": "progress", "player": event["player"]})

    def race_deleted(self, event):
        self.send_json({"type": "deleted"})
