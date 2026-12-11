import json
from datetime import timedelta

from asgiref.sync import async_to_sync
from channels.db import database_sync_to_async
from django.contrib.auth.models import User
from django.test import Client, TestCase, TransactionTestCase
from django.utils import timezone

from practice.models import TextSample, TypingSession

from .models import RACE_TIME_LIMIT_SECONDS, Race, RaceParticipant


def post_json(client, url, data=None):
    return client.post(url, data=json.dumps(data or {}), content_type="application/json")


class RaceFlowTests(TestCase):
    def setUp(self):
        self.host = User.objects.create_user("host", password="abc")
        self.guest = User.objects.create_user("guest", password="abc")
        self.text = TextSample.objects.create(lang="en", category="story", title="T", body="hello world")

    def create_race(self):
        self.client.force_login(self.host)
        response = post_json(self.client, "/api/races/", {"lang": "en", "category": "any", "max_players": 4})
        self.assertEqual(response.status_code, 201)
        return response.json()["code"]

    def test_full_race_saves_results_for_each_player(self):
        code = self.create_race()

        self.client.force_login(self.guest)
        self.assertEqual(post_json(self.client, f"/api/races/{code}/join/").status_code, 200)

        self.client.force_login(self.host)
        self.assertEqual(post_json(self.client, f"/api/races/{code}/start/").status_code, 200)

        # Sanoq davomida progress qabul qilinmaydi
        response = post_json(self.client, f"/api/races/{code}/progress/", {"correct": 3, "errors": 0})
        self.assertEqual(response.status_code, 409)

        # Vaqtni o'tkazib, poyga boshlanganini simulyatsiya qilamiz
        race = Race.objects.get(code=code)
        race.started_at = timezone.now() - timedelta(seconds=5)
        race.save(update_fields=["started_at"])

        response = post_json(self.client, f"/api/races/{code}/progress/", {"correct": 11, "errors": 1})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "running")

        self.client.force_login(self.guest)
        response = post_json(self.client, f"/api/races/{code}/progress/", {"correct": 11, "errors": 2})
        self.assertEqual(response.json()["status"], "finished")

        self.assertEqual(TypingSession.objects.filter(mode="race").count(), 2)
        host_row = RaceParticipant.objects.get(race=race, user=self.host)
        self.assertTrue(host_row.saved)
        self.assertEqual(host_row.position, 1)
        guest_row = RaceParticipant.objects.get(race=race, user=self.guest)
        self.assertEqual(guest_row.position, 2)

    def test_only_host_can_start_and_two_players_are_needed(self):
        code = self.create_race()
        self.client.force_login(self.host)
        response = post_json(self.client, f"/api/races/{code}/start/")
        self.assertEqual(response.json()["error"], "not_enough_players")

        self.client.force_login(self.guest)
        post_json(self.client, f"/api/races/{code}/join/")
        response = post_json(self.client, f"/api/races/{code}/start/")
        self.assertEqual(response.status_code, 403)

    def test_expired_race_saves_unfinished_players(self):
        code = self.create_race()
        self.client.force_login(self.guest)
        post_json(self.client, f"/api/races/{code}/join/")
        self.client.force_login(self.host)
        post_json(self.client, f"/api/races/{code}/start/")

        race = Race.objects.get(code=code)
        race.started_at = timezone.now() - timedelta(seconds=RACE_TIME_LIMIT_SECONDS + 10)
        race.save(update_fields=["started_at"])

        response = self.client.get(f"/api/races/{code}/")
        self.assertEqual(response.json()["status"], "finished")
        self.assertEqual(TypingSession.objects.filter(mode="race", user=self.host).count(), 1)

    def test_others_get_45_seconds_after_the_first_finish(self):
        code = self.create_race()
        self.client.force_login(self.guest)
        post_json(self.client, f"/api/races/{code}/join/")
        self.client.force_login(self.host)
        post_json(self.client, f"/api/races/{code}/start/")
        race = Race.objects.get(code=code)
        race.started_at = timezone.now() - timedelta(seconds=10)
        race.save(update_fields=["started_at"])

        body = post_json(self.client, f"/api/races/{code}/progress/", {"correct": 11, "errors": 0}).json()
        self.assertEqual(body["status"], "running")  # mehmon hali yozmoqda
        ends_at = timezone.datetime.fromisoformat(body["ends_at"])
        finished_at = RaceParticipant.objects.get(race=race, user=self.host).finished_at
        self.assertAlmostEqual((ends_at - finished_at).total_seconds(), 45, delta=1)

        # 45 soniya o'tdi: poyga tugaydi, mehmonning yozgani saqlanadi
        RaceParticipant.objects.filter(race=race, user=self.host).update(finished_at=timezone.now() - timedelta(seconds=46))
        self.client.force_login(self.guest)
        self.assertEqual(self.client.get(f"/api/races/{code}/").json()["status"], "finished")
        self.assertTrue(RaceParticipant.objects.get(race=race, user=self.guest).saved)

    def test_open_races_are_listed_for_everyone_until_full(self):
        self.client.force_login(self.host)
        code = post_json(self.client, "/api/races/", {"lang": "en", "category": "any", "max_players": 2}).json()["code"]
        # Boshqa foydalanuvchi ham, mehmon ham ochiq poygani ko'radi
        self.client.force_login(self.guest)
        self.assertEqual([r["code"] for r in self.client.get("/api/races/").json()["races"]], [code])
        self.client.logout()
        self.assertEqual([r["code"] for r in self.client.get("/api/races/").json()["races"]], [code])
        self.assertEqual(post_json(self.client, f"/api/races/{code}/join/").status_code, 401)

        # Qo'shilgach poyga to'ldi: boshqalar uchun ro'yxatdan yo'qoladi, a'zo esa o'z poygasini ko'radi
        self.client.force_login(self.guest)
        self.assertEqual(post_json(self.client, f"/api/races/{code}/join/").status_code, 200)
        mine = self.client.get("/api/races/").json()["races"]
        self.assertEqual([(r["code"], r.get("is_mine")) for r in mine], [(code, True)])
        late = User.objects.create_user("late", password="abc")
        self.client.force_login(late)
        self.assertEqual(self.client.get("/api/races/").json()["races"], [])
        self.assertEqual(post_json(self.client, f"/api/races/{code}/join/").status_code, 409)

        # Boshlangan poyga ro'yxatda ko'rinmaydi va unga qo'shilib bo'lmaydi
        self.client.force_login(self.host)
        post_json(self.client, f"/api/races/{code}/start/")
        self.client.force_login(late)
        self.assertEqual(self.client.get("/api/races/").json()["races"], [])

    def test_race_can_have_a_name(self):
        self.client.force_login(self.host)
        body = post_json(
            self.client, "/api/races/", {"lang": "en", "category": "any", "max_players": 4, "name": "  9-B   sinf  poygasi "}
        ).json()
        self.assertEqual(body["name"], "9-B sinf poygasi")
        self.assertEqual(self.client.get(f"/api/races/{body['code']}/").json()["name"], "9-B sinf poygasi")

    def test_anonymous_user_cannot_create_race(self):
        response = post_json(self.client, "/api/races/", {"lang": "en", "category": "any", "max_players": 4})
        self.assertEqual(response.status_code, 401)

    def test_fifteen_player_race(self):
        self.client.force_login(self.host)
        response = post_json(self.client, "/api/races/", {"lang": "en", "category": "any", "max_players": 15})
        self.assertEqual(response.status_code, 201)
        code = response.json()["code"]

        for i in range(14):
            user = User.objects.create_user(f"p{i}", password="abc")
            self.client.force_login(user)
            self.assertEqual(post_json(self.client, f"/api/races/{code}/join/").status_code, 200)

        extra = User.objects.create_user("extra", password="abc")
        self.client.force_login(extra)
        self.assertNotEqual(post_json(self.client, f"/api/races/{code}/join/").status_code, 200)

        self.client.force_login(self.host)
        response = post_json(self.client, f"/api/races/{code}/start/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["participants"]), 15)

    def test_more_than_fifteen_is_rejected(self):
        self.client.force_login(self.host)
        response = post_json(self.client, "/api/races/", {"lang": "en", "category": "any", "max_players": 16})
        self.assertEqual(response.status_code, 400)


class WS:
    """Minimal WebSocket test mijozi (channels.testing daphne talab qiladi)."""

    def __init__(self, path, headers):
        from asgiref.testing import ApplicationCommunicator

        from config.asgi import application

        scope = {
            "type": "websocket",
            "path": path,
            "raw_path": path.encode(),
            "query_string": b"",
            "headers": headers,
            "subprotocols": [],
            "client": ("127.0.0.1", 1),
            "server": ("localhost", 80),
        }
        self.comm = ApplicationCommunicator(application, scope)

    async def connect(self):
        await self.comm.send_input({"type": "websocket.connect"})
        reply = await self.comm.receive_output(5)
        return reply["type"] == "websocket.accept"

    async def send_json(self, data):
        await self.comm.send_input({"type": "websocket.receive", "text": json.dumps(data)})

    async def receive_json(self, timeout=5):
        reply = await self.comm.receive_output(timeout)
        return json.loads(reply["text"])

    async def close(self):
        await self.comm.send_input({"type": "websocket.disconnect", "code": 1000})
        await self.comm.wait(1)


class RaceWebSocketTests(TransactionTestCase):
    """WebSocket: holat ulanishda yuboriladi, progress boshqa o'yinchilarga yetib boradi."""

    def setUp(self):
        self.host = User.objects.create_user("host", password="abc")
        self.guest = User.objects.create_user("guest", password="abc")
        TextSample.objects.create(lang="en", category="story", title="T", body="hello world")
        self.client.force_login(self.host)
        self.code = post_json(self.client, "/api/races/", {"lang": "en", "category": "any", "max_players": 4}).json()["code"]
        self.client.force_login(self.guest)
        post_json(self.client, f"/api/races/{self.code}/join/")

    def cookie_for(self, user):
        client = Client()
        client.force_login(user)
        return [
            (b"cookie", f"sessionid={client.cookies['sessionid'].value}".encode()),
            (b"origin", b"http://localhost"),
        ]

    def communicator(self, user):
        return WS(f"/ws/races/{self.code}/", self.cookie_for(user))

    def test_progress_is_broadcast_to_other_players(self):
        host_ws = self.communicator(self.host)
        guest_ws = self.communicator(self.guest)

        async def scenario():
            self.assertTrue(await host_ws.connect())
            self.assertTrue(await guest_ws.connect())
            first = await host_ws.receive_json()
            self.assertEqual(first["type"], "state")
            self.assertEqual(len(first["state"]["participants"]), 2)
            await guest_ws.receive_json()

            # Poygani boshlangan holatga keltiramiz
            await database_sync_to_async(self.start_race_in_past)()
            await host_ws.send_json({"type": "progress", "correct": 5, "errors": 0})

            message = await guest_ws.receive_json()
            self.assertEqual(message["type"], "progress")
            self.assertEqual(message["player"]["username"], "host")
            self.assertEqual(message["player"]["correct"], 5)

            await host_ws.close()
            await guest_ws.close()

        async_to_sync(scenario)()

    def test_anonymous_socket_is_rejected(self):
        async def scenario():
            ws = WS(f"/ws/races/{self.code}/", [(b"origin", b"http://localhost")])
            self.assertFalse(await ws.connect())

        async_to_sync(scenario)()

    def test_impossible_speed_is_capped(self):
        self.start_race_in_past(seconds=0.1)
        self.client.force_login(self.host)
        post_json(self.client, f"/api/races/{self.code}/progress/", {"correct": 11, "errors": 0})
        row = RaceParticipant.objects.get(race__code=self.code, user=self.host)
        self.assertLess(row.correct, 11)
        self.assertIsNone(row.finished_at)

    def start_race_in_past(self, seconds=5):
        race = Race.objects.get(code=self.code)
        race.status = "running"
        race.started_at = timezone.now() - timedelta(seconds=seconds)
        race.save(update_fields=["status", "started_at"])
