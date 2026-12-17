from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    FormSubmitView, LeadFormViewSet, MetaLeadViewSet, MetaPageViewSet, MetaWebhookView, SheetRowsView,
    TelegramWebhookView,
)

router = DefaultRouter()
router.register("forms", LeadFormViewSet, basename="lead-form")
router.register("meta/pages", MetaPageViewSet, basename="meta-page")
router.register("meta/leads", MetaLeadViewSet, basename="meta-lead")

urlpatterns = [
    path("forms/<str:token>/submit/", FormSubmitView.as_view(), name="form-submit"),
    path("forms/<str:token>/rows/", SheetRowsView.as_view(), name="form-sheet-rows"),
    path("meta/webhook/", MetaWebhookView.as_view(), name="meta-webhook"),
    path("telegram/webhook/", TelegramWebhookView.as_view(), name="telegram-webhook"),
    path("", include(router.urls)),
]
