from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ContactViewSet, LeadViewSet

router = DefaultRouter()
router.register("leads", LeadViewSet, basename="lead")
router.register("contacts", ContactViewSet, basename="contact")

urlpatterns = [path("", include(router.urls))]
