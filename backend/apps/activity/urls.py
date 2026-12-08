from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import LeadFeedView, NoteViewSet, TaskViewSet

router = DefaultRouter()
router.register("tasks", TaskViewSet, basename="task")
router.register("notes", NoteViewSet, basename="note")

urlpatterns = [
    path("leads/<int:pk>/feed/", LeadFeedView.as_view(), name="lead-feed"),
    path("", include(router.urls)),
]
