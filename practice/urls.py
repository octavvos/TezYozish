from django.shortcuts import render
from django.urls import path

from . import api
from .daily import daily_api
from .leaderboard import leaderboard_api

app_name = "practice"


def index(request):
    return render(request, "practice/index.html")


def practice_page(request):
    return render(request, "practice/practice.html")


def lessons_page(request):
    return render(request, "practice/lessons.html")


def history_page(request):
    return render(request, "practice/history.html")


def leaderboard_page(request):
    return render(request, "practice/leaderboard.html")


def daily_page(request):
    return render(request, "practice/daily.html")


urlpatterns = [
    path("", index, name="index"),
    path("practice/", practice_page, name="practice"),
    path("lessons/", lessons_page, name="lessons"),
    path("history/", history_page, name="history"),
    path("leaderboard/", leaderboard_page, name="leaderboard"),
    path("daily/", daily_page, name="daily"),
    path("api/daily/", daily_api, name="api_daily"),
    path("api/achievements/", api.achievements_api, name="api_achievements"),
    path("api/leaderboard/", leaderboard_api, name="api_leaderboard"),
    path("api/texts/random/", api.random_text_api, name="api_random_text"),
    path("api/sessions/", api.sessions_api, name="api_sessions"),
    path("api/lessons/", api.lessons_api, name="api_lessons"),
    path("api/lessons/text/", api.lesson_text_api, name="api_lesson_text"),
    path("api/lessons/progress/", api.lesson_progress_api, name="api_lesson_progress"),
]
