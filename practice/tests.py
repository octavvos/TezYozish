import json

from django.contrib.auth.models import User
from django.test import TestCase

from . import lessons
from .models import LessonProgress, TextSample, TypingSession, calculate_metrics


def post_json(client, url, data):
    return client.post(url, data=json.dumps(data), content_type="application/json")


class RegistrationTests(TestCase):
    def test_register_with_short_password_is_rejected(self):
        response = post_json(self.client, "/api/auth/register/", {"username": "ali", "password": "ab"})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"], "password_short")

    def test_register_with_three_char_password_and_optional_names(self):
        response = post_json(self.client, "/api/auth/register/", {"username": "ali", "password": "abc"})
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(username="ali")
        self.assertEqual(user.first_name, "")
        self.assertTrue(user.check_password("abc"))

    def test_duplicate_username_is_case_insensitive(self):
        User.objects.create_user("Ali", password="abc")
        response = post_json(self.client, "/api/auth/register/", {"username": "ali", "password": "abc"})
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["error"], "username_taken")

    def test_invalid_username_is_rejected(self):
        response = post_json(self.client, "/api/auth/register/", {"username": "a b", "password": "abc"})
        self.assertEqual(response.json()["error"], "username_invalid")

    def test_login_and_me(self):
        User.objects.create_user("ali", password="abc")
        response = post_json(self.client, "/api/auth/login/", {"username": "ali", "password": "abc"})
        self.assertEqual(response.status_code, 200)
        me = self.client.get("/api/auth/me/").json()
        self.assertTrue(me["authenticated"])
        self.assertEqual(me["username"], "ali")


class MetricsTests(TestCase):
    def test_metrics_formula(self):
        wpm, accuracy = calculate_metrics(correct_chars=50, errors=5, seconds=10)
        self.assertEqual(wpm, 60.0)
        self.assertEqual(accuracy, 90.9)


class SoloSessionTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("ali", password="abc")
        self.text = TextSample.objects.create(lang="en", category="story", title="T", body="a" * 50)

    def test_anonymous_session_is_rejected(self):
        response = post_json(
            self.client,
            "/api/sessions/",
            {"text_id": self.text.id, "correct_chars": 50, "errors": 0, "seconds": 10},
        )
        self.assertEqual(response.status_code, 401)

    def test_session_is_saved_with_metrics(self):
        self.client.force_login(self.user)
        response = post_json(
            self.client,
            "/api/sessions/",
            {"text_id": self.text.id, "correct_chars": 50, "errors": 5, "seconds": 10},
        )
        self.assertEqual(response.status_code, 201)
        session = TypingSession.objects.get(user=self.user)
        self.assertEqual(session.mode, "solo")
        self.assertEqual(session.wpm, 60.0)

        history = self.client.get("/api/sessions/").json()
        self.assertEqual(history["summary"]["count"], 1)
        self.assertEqual(history["summary"]["best_wpm"], 60.0)

    def test_impossible_correct_count_is_rejected(self):
        self.client.force_login(self.user)
        response = post_json(
            self.client,
            "/api/sessions/",
            {"text_id": self.text.id, "correct_chars": 500, "errors": 0, "seconds": 10},
        )
        self.assertEqual(response.status_code, 400)


class LessonCurriculumTests(TestCase):
    def test_every_lesson_has_text_typable_with_learned_keys(self):
        for lang in lessons.UNITS:
            units = lessons.all_units(lang)
            for lesson in lessons.curriculum(lang)["lessons"]:
                n, unit = lesson["n"], lesson["unit"]
                text = lessons.lesson_text(lang, n, seed=n)
                if lesson["kind"] == "intro":
                    continue
                if lesson["kind"] == "game":
                    self.assertEqual(len(text.split(" ")), lessons.GAME_ITEMS)
                self.assertGreaterEqual(len(text), 20, (lang, n))
                if units[unit] == "*" or lessons.is_speed_unit(units[unit]) or lessons.is_tip_unit(units[unit]):
                    continue  # bosh harflar, tinish belgilari, tezlik va maslahat bosqichlari: hamma tugmalar
                keys = lessons.learned_keys(lang, unit) | {" "}
                self.assertTrue(set(text) <= keys, (lang, n, set(text) - keys))

    def test_every_key_gets_its_own_lesson(self):
        for lang, units in lessons.UNITS.items():
            single = {l["keys"] for l in lessons.curriculum(lang)["lessons"] if l["kind"] == "key"}
            for keys in units:
                if keys != "*":
                    self.assertTrue(set(keys) <= single, (lang, keys))
        self.assertEqual(lessons.lesson_kind("en", 0), "intro")
        first = lessons.lesson_text("en", 1, seed=1)
        self.assertEqual(set(first), {"f", " "})

    def test_targets_grow_and_stars(self):
        self.assertLess(lessons.target_wpm("en", 0), lessons.target_wpm("en", lessons.lesson_count("en") - 1))
        # Yakuniy bosqich: tezlik ham, aniqlik ham kerak
        self.assertEqual(lessons.stars_for(10, 9, 100), 0)
        self.assertEqual(lessons.stars_for(10, 30, 89), 0)
        self.assertEqual(lessons.stars_for(10, 10, 90), 1)
        self.assertEqual(lessons.stars_for(10, 15, 95), 2)
        self.assertEqual(lessons.stars_for(10, 20, 98), 3)
        # Harflarni o'rganishda ham tezlik maqsadi kerak, aniqlik esa 80%
        self.assertEqual(lessons.stars_for(10, 9, 100, min_accuracy=80), 0)
        self.assertEqual(lessons.stars_for(10, 10, 82, min_accuracy=80), 1)
        self.assertTrue(all(l["require_speed"] for l in lessons.curriculum("uz")["lessons"] if l["target"]))

    def test_speed_stages_lead_to_fifty_wpm(self):
        for lang in ("uz", "ru", "en"):
            course = lessons.curriculum(lang)["lessons"]
            typing = [l for l in course if l["target"] and l["kind"] != "tip"]
            self.assertEqual(typing[-1]["target"], 50)
            self.assertEqual(typing[-1]["kind"], "test")
            speed = [l for l in course if l["kind"] in ("fastwords", "text", "test")]
            self.assertTrue(speed)
            for l in speed:
                text = lessons.lesson_text(lang, l["n"], seed=3)
                self.assertGreaterEqual(len(text), 60)
                self.assertLessEqual(len(text), 400)  # progress API shuncha belgigacha qabul qiladi

    def test_tip_lessons(self):
        """Oxirida 100 ta maslahat darsi: tez yozish haqidagi matnlar, oldingi darslar joyida qoladi."""
        for lang in ("uz", "ru", "en"):
            data = lessons.curriculum(lang)
            course = data["lessons"]
            tips = [l for l in course if l["kind"] == "tip"]
            self.assertEqual(len(tips), 100)
            self.assertEqual(len(data["tip_titles"]), 10)
            self.assertEqual(course[-len(tips)]["n"], len(course) - 100)  # hammasi eng oxirida
            self.assertTrue(all(lessons.is_tip_unit(data["units"][l["unit"]]) for l in tips))
            self.assertEqual(tips[0]["target"], 50)
            keys = set()
            for k in lessons.UNITS[lang]:
                if k != "*":
                    keys.update(k)
            texts = set()
            for l in tips:
                text = lessons.lesson_text(lang, l["n"])
                self.assertTrue(60 <= len(text) <= 400, text)
                self.assertTrue(all(ch == " " or ch.lower() in keys for ch in text), text)
                texts.add(text)
            self.assertEqual(len(texts), 100)

    def test_public_endpoints(self):
        data = self.client.get("/api/lessons/?lang=ru").json()
        self.assertEqual(len(data["lessons"]), lessons.lesson_count("ru"))
        self.assertEqual(data["progress"], {})
        text = self.client.get("/api/lessons/text/?lang=uz&n=4").json()["text"]
        self.assertTrue(text)
        self.assertEqual(self.client.get("/api/lessons/text/?lang=uz&n=999").status_code, 400)


class LessonProgressTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("ali", password="abc")
        self.client.force_login(self.user)

    def watch_intro(self, lang="en"):
        return post_json(self.client, "/api/lessons/progress/", {"lang": lang, "n": 0, "watched": True})

    def send(self, n, chars=60, errors=0, seconds=30, lang="en"):
        return post_json(
            self.client,
            "/api/lessons/progress/",
            {"lang": lang, "n": n, "chars": chars, "errors": errors, "seconds": seconds},
        )

    def test_speed_and_accuracy_are_both_required(self):
        self.assertTrue(self.watch_intro().json()["passed"])
        # 60 belgi / 30 s = 24 wpm, lekin aniqlik 60/80 = 75%
        body = self.send(1, errors=20).json()
        self.assertFalse(body["passed"])
        # Juda sekin (60 belgi / 600 s = 1.2 wpm), aniq bo'lsa ham tugallanmaydi
        self.assertFalse(self.send(1, seconds=600).json()["passed"])
        self.assertFalse(LessonProgress.objects.get(user=self.user, lang="en", level=1).completed)
        # 60 belgi / 60 s = 12 wpm, aniqlik 100%: birinchi dars maqsadi 5 wpm
        body = self.send(1, seconds=60).json()
        self.assertTrue(body["passed"])
        self.assertEqual(body["wpm"], 12.0)

        row = LessonProgress.objects.get(user=self.user, lang="en", level=1)
        self.assertTrue(row.completed)
        self.assertEqual(row.attempts, 3)
        self.assertGreaterEqual(row.stars, 1)

    def test_best_result_is_kept(self):
        self.watch_intro()
        self.send(1, seconds=10)
        self.send(1, seconds=60, errors=5)
        row = LessonProgress.objects.get(user=self.user, lang="en", level=1)
        self.assertEqual(row.best_wpm, 72.0)
        self.assertEqual(row.stars, 3)

    def test_any_lesson_can_be_practised(self):
        # Oldingi darslar o'tilmagan bo'lsa ham istalgan dars ochiq
        body = self.send(10, seconds=30).json()
        self.assertTrue(body["passed"])
        self.assertFalse(LessonProgress.objects.filter(user=self.user, level__lt=10).exists())

    def test_impossible_speed_is_rejected(self):
        self.watch_intro()
        self.assertEqual(self.send(1, chars=300, seconds=1).status_code, 400)
        # Ko'rsatma "ko'rildi" belgisisiz o'tmaydi
        self.assertEqual(post_json(self.client, "/api/lessons/progress/", {"lang": "en", "n": 0}).status_code, 400)

    def test_game_needs_enough_catches(self):
        n = next(l["n"] for l in lessons.curriculum("en")["lessons"] if l["kind"] == "game")
        for i in range(n):
            LessonProgress.objects.create(user=self.user, lang="en", level=i, completed=True)
        url = "/api/lessons/progress/"
        body = post_json(self.client, url, {"lang": "en", "n": n, "caught": 10, "total": 20, "errors": 3}).json()
        self.assertFalse(body["passed"])
        body = post_json(self.client, url, {"lang": "en", "n": n, "caught": 20, "total": 20, "errors": 1}).json()
        self.assertTrue(body["passed"])
        self.assertEqual(body["stars"], 3)
        self.assertEqual(post_json(self.client, url, {"lang": "en", "n": n, "caught": 30, "total": 30, "errors": 0}).status_code, 400)

    def test_progress_listed(self):
        self.watch_intro()
        data = self.client.get("/api/lessons/?lang=en").json()
        self.assertTrue(data["progress"]["0"]["completed"])

    def test_graduate_badge_after_all_lessons(self):
        count = lessons.lesson_count("uz")
        for n in range(count - 1):
            LessonProgress.objects.create(user=self.user, lang="uz", level=n, completed=True, stars=1)
        body = self.send(count - 1, lang="uz", chars=150, seconds=30).json()
        self.assertIn("lessons_all", body["new_badges"])


class LeaderboardTests(TestCase):
    def setUp(self):
        self.text = TextSample.objects.create(lang="en", category="story", title="T", body="a" * 50)
        self.fast = User.objects.create_user("fast", password="abc")
        self.slow = User.objects.create_user("slow", password="abc")
        self.few = User.objects.create_user("few", password="abc")
        for wpm_seconds in (10, 10, 10):
            TypingSession.objects.create(user=self.fast, text=self.text, lang="en", correct_chars=50, errors=0, total_chars=50, seconds=wpm_seconds, wpm=60, accuracy=100)
        for _ in range(3):
            TypingSession.objects.create(user=self.slow, text=self.text, lang="en", correct_chars=50, errors=0, total_chars=50, seconds=20, wpm=30, accuracy=95)
        TypingSession.objects.create(user=self.few, text=self.text, lang="en", correct_chars=50, errors=0, total_chars=50, seconds=5, wpm=120, accuracy=100)

    def test_ranking_orders_by_best_wpm_and_requires_min_sessions(self):
        rows = self.client.get("/api/leaderboard/").json()["rows"]
        self.assertEqual([r["username"] for r in rows], ["fast", "slow"])
        self.assertEqual(rows[0]["rank"], 1)
        self.assertEqual(rows[1]["best_wpm"], 30.0)

    def test_language_filter_excludes_other_languages(self):
        rows = self.client.get("/api/leaderboard/?lang=ru").json()["rows"]
        self.assertEqual(rows, [])

    def test_marks_current_user(self):
        self.client.force_login(self.slow)
        rows = self.client.get("/api/leaderboard/").json()["rows"]
        self.assertTrue(next(r for r in rows if r["username"] == "slow")["is_me"])

    def test_invalid_filter_is_rejected(self):
        response = self.client.get("/api/leaderboard/?period=year")
        self.assertEqual(response.status_code, 400)


class DailyChallengeTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("ali", password="abc")
        self.other = User.objects.create_user("vali", password="abc")
        for i in range(5):
            TextSample.objects.create(lang="uz", category="story", title=f"T{i}", body="salom dunyo " * 10)
        TextSample.objects.create(lang="en", category="story", title="E", body="hello world " * 10)

    def save_daily(self, user, text_id, seconds):
        self.client.force_login(user)
        return post_json(
            self.client,
            "/api/sessions/",
            {"text_id": text_id, "correct_chars": 120, "errors": 0, "seconds": seconds, "mode": "daily"},
        )

    def test_everyone_gets_the_same_text_today(self):
        first = self.client.get("/api/daily/?lang=uz").json()["text"]["id"]
        self.client.force_login(self.user)
        second = self.client.get("/api/daily/?lang=uz").json()["text"]["id"]
        self.assertEqual(first, second)

    def test_ranking_uses_best_attempt_per_user(self):
        text_id = self.client.get("/api/daily/?lang=uz").json()["text"]["id"]
        self.assertEqual(self.save_daily(self.user, text_id, 60).status_code, 201)
        self.assertEqual(self.save_daily(self.user, text_id, 30).status_code, 201)
        self.assertEqual(self.save_daily(self.other, text_id, 45).status_code, 201)

        self.client.force_login(self.user)
        data = self.client.get("/api/daily/?lang=uz").json()
        self.assertEqual([r["username"] for r in data["rows"]], ["ali", "vali"])
        self.assertEqual(data["rows"][0]["attempts"], 2)
        self.assertEqual(data["me"]["rank"], 1)

    def test_other_text_cannot_be_saved_as_daily(self):
        today_id = self.client.get("/api/daily/?lang=uz").json()["text"]["id"]
        other_id = TextSample.objects.filter(lang="uz").exclude(id=today_id).first().id
        response = self.save_daily(self.user, other_id, 60)
        self.assertEqual(response.status_code, 409)

    def test_impossible_speed_is_rejected(self):
        text_id = self.client.get("/api/daily/?lang=uz").json()["text"]["id"]
        # 120 belgi 1 soniyada = 1440 so'z/daq
        self.assertEqual(self.save_daily(self.user, text_id, 1).json()["error"], "too_fast")


class AchievementTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("ali", password="abc")
        self.text = TextSample.objects.create(lang="uz", category="story", title="T", body="a" * 200)
        self.client.force_login(self.user)

    def test_first_session_awards_badges_once(self):
        payload = {"text_id": self.text.id, "correct_chars": 200, "errors": 0, "seconds": 60}
        first = post_json(self.client, "/api/sessions/", payload).json()
        # 200 belgi / 60 s = 40 so'z/daq, xatosiz
        self.assertEqual(set(first["new_badges"]), {"first_text", "wpm_30", "perfect"})
        second = post_json(self.client, "/api/sessions/", payload).json()
        self.assertEqual(second["new_badges"], [])

    def test_level_and_streak(self):
        post_json(self.client, "/api/sessions/", {"text_id": self.text.id, "correct_chars": 200, "errors": 5, "seconds": 120})
        data = self.client.get("/api/achievements/").json()
        self.assertEqual(data["xp"], 200)
        self.assertEqual(data["level"], 3)  # 50·2² = 200
        self.assertEqual(data["stats"]["streak"], 1)
        earned = {b["key"] for b in data["badges"] if b["earned"]}
        self.assertIn("first_text", earned)
        self.assertNotIn("perfect", earned)


class LessonRecheckMigrationTests(TestCase):
    def test_slow_completed_lessons_are_reopened(self):
        import importlib
        from django.apps import apps as global_apps

        recheck = importlib.import_module("practice.migrations.0006_recheck_lessons_with_speed").recheck
        user = User.objects.create_user("old", password="abc")
        fast = LessonProgress.objects.create(user=user, lang="en", level=1, completed=True, stars=1, best_wpm=30, best_accuracy=99)
        slow = LessonProgress.objects.create(user=user, lang="en", level=2, completed=True, stars=1, best_wpm=2, best_accuracy=99)
        intro = LessonProgress.objects.create(user=user, lang="en", level=0, completed=True)
        recheck(global_apps, None)
        fast.refresh_from_db(); slow.refresh_from_db(); intro.refresh_from_db()
        self.assertTrue(fast.completed)
        self.assertEqual(fast.stars, 3)
        self.assertFalse(slow.completed)
        self.assertEqual(slow.stars, 0)
        self.assertTrue(intro.completed)
