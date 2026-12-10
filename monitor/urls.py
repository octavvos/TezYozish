from django.urls import path

from . import api

app_name = "monitor"

urlpatterns = [
    path("boshqaruv/", api.panel_page, name="panel"),
    path("api/presence/", api.presence_api, name="api_presence"),
    path("api/boshqaruv/", api.overview_api, name="api_overview"),
    path("api/boshqaruv/user/<int:user_id>/", api.user_detail_api, name="api_user"),
]
