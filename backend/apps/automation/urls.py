from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import DistributionView, NotificationViewSet, TelegramLinkView

router = DefaultRouter()
router.register("notifications", NotificationViewSet, basename="notification")

urlpatterns = [
    path("notifications/telegram-link/", TelegramLinkView.as_view(), name="telegram-link"),
    path("distribution/", DistributionView.as_view(), name="distribution"),
    path("", include(router.urls)),
]
