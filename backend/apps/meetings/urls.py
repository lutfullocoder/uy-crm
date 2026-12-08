from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import DayOffViewSet, MeetingViewSet, WorkScheduleViewSet

router = DefaultRouter()
router.register("meetings", MeetingViewSet, basename="meeting")
router.register("work-schedules", WorkScheduleViewSet, basename="work-schedule")
router.register("days-off", DayOffViewSet, basename="day-off")

urlpatterns = [path("", include(router.urls))]
