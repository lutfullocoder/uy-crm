from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    ApartmentViewSet, BookingViewSet, BuildingViewSet, EntranceViewSet, ImportTemplateView, ImportView,
    ProjectViewSet, SaleViewSet,
)

router = DefaultRouter()
router.register("projects", ProjectViewSet, basename="project")
router.register("buildings", BuildingViewSet, basename="building")
router.register("entrances", EntranceViewSet, basename="entrance")
router.register("apartments", ApartmentViewSet, basename="apartment")
router.register("bookings", BookingViewSet, basename="booking")
router.register("sales", SaleViewSet, basename="sale")

urlpatterns = [
    path("import-template/", ImportTemplateView.as_view(), name="realty-import-template"),
    path("import/", ImportView.as_view(), name="realty-import"),
    path("", include(router.urls)),
]
