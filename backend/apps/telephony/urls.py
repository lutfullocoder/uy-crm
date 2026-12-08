from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CallViewSet, PbxWebhookView

router = DefaultRouter()
router.register("calls", CallViewSet, basename="call")

urlpatterns = [
    path("onlinepbx/<str:token>/", PbxWebhookView.as_view(), name="onlinepbx-webhook"),
    path("", include(router.urls)),
]
