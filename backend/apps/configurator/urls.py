from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CustomFieldViewSet, PipelineViewSet, ReferenceItemViewSet, StageViewSet, TagViewSet, TaskTypeViewSet,
)

router = DefaultRouter()
router.register("pipelines", PipelineViewSet, basename="pipeline")
router.register("stages", StageViewSet, basename="stage")
router.register("fields", CustomFieldViewSet, basename="field")
router.register("references", ReferenceItemViewSet, basename="reference")
router.register("tags", TagViewSet, basename="tag")
router.register("task-types", TaskTypeViewSet, basename="task-type")

urlpatterns = [path("", include(router.urls))]
