from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import DashboardView, SalesPlanViewSet, StaffRatingView

router = DefaultRouter()
router.register("plans", SalesPlanViewSet, basename="plan")

urlpatterns = [
    path("", DashboardView.as_view(), name="dashboard"),
    path("staff/", StaffRatingView.as_view(), name="dashboard-staff"),
    path("", include(router.urls)),
]
