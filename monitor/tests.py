import json

from django.contrib.auth.models import User
from django.test import TestCase

from practice.models import LessonProgress

from .models import Presence


def post(client, data):
    return client.post("/api/presence/", json.dumps(data), content_type="application/json")


class PresenceTests(TestCase):
    def test_guest_and_user_heartbeats(self):
        self.assertEqual(post(self.client, {"cid": "guest12345", "path": "/practice/", "typing": True}).status_code, 200)
        user = User.objects.create_user("ali", password="abc")
        self.client.force_login(user)
        detail = {"lang": "uz", "n": 7, "unit": 2, "kind": "key", "keys": "d", "state": "typing"}
        post(self.client, {"cid": "user123456", "path": "/lessons/", "detail": detail})
        row = Presence.objects.get(client="user123456")
        self.assertEqual(row.user, user)
        self.assertEqual(row.detail["n"], 7)
        self.assertTrue(Presence.objects.get(client="guest12345").typing)

    def test_bad_client_id_is_rejected(self):
        self.assertEqual(post(self.client, {"cid": "../x", "path": "/"}).status_code, 400)

    def test_leaving_removes_from_online(self):
        post(self.client, {"cid": "guest12345", "path": "/"})
        post(self.client, {"cid": "guest12345", "path": "/", "leave": True})
        self.assertTrue(Presence.objects.get(client="guest12345").left)

    def test_hidden_tab_does_not_override_active_one(self):
        post(self.client, {"cid": "guest12345", "path": "/lessons/"})
        post(self.client, {"cid": "guest12345", "path": "/history/", "hidden": True})
        self.assertEqual(Presence.objects.get(client="guest12345").path, "/lessons/")


class PanelTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("boss", password="abc")
        self.user = User.objects.create_user("ali", password="abc")

    def test_panel_is_hidden_from_everyone_else(self):
        for url in ("/boshqaruv/", "/api/boshqaruv/", f"/api/boshqaruv/user/{self.user.id}/"):
            self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_login(self.user)
        self.assertEqual(self.client.get("/api/boshqaruv/").status_code, 404)

    def test_admin_sees_online_people_and_lesson_stage(self):
        LessonProgress.objects.create(user=self.user, lang="uz", level=0, completed=True)
        LessonProgress.objects.create(user=self.user, lang="uz", level=1, completed=True)
        self.client.force_login(self.user)
        post(self.client, {"cid": "aliclient1", "path": "/lessons/", "detail": {"n": 3}})
        self.client.logout()
        post(self.client, {"cid": "guest12345", "path": "/"})

        self.client.force_login(self.admin)
        self.assertEqual(self.client.get("/boshqaruv/").status_code, 200)
        data = self.client.get("/api/boshqaruv/").json()
        self.assertEqual(data["counts"]["online"], 2)
        self.assertEqual(data["counts"]["online_users"], 1)
        self.assertEqual(data["counts"]["online_guests"], 1)
        ali = next(u for u in data["users"] if u["username"] == "ali")
        self.assertTrue(ali["online"])
        self.assertEqual(ali["lessons"]["uz"]["done"], 2)
        self.assertEqual(ali["lessons"]["uz"]["next"], 3)
        self.assertEqual(ali["lessons"]["uz"]["unit"], 1)

        detail = self.client.get(f"/api/boshqaruv/user/{self.user.id}/").json()
        self.assertEqual(len(detail["lessons"]), 2)
