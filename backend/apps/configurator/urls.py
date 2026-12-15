from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CompanySettingsView,
    CustomFieldViewSet, PipelineViewSet, ProductViewSet, ReferenceItemViewSet, ScriptViewSet, StageViewSet, TagViewSet,
    TaskTypeViewSet,
)

router = DefaultRouter()
router.register("pipelines", PipelineViewSet, basename="pipeline")
router.register("stages", StageViewSet, basename="stage")
router.register("fields", CustomFieldViewSet, basename="field")
router.register("references", ReferenceItemViewSet, basename="reference")
router.register("tags", TagViewSet, basename="tag")
router.register("task-types", TaskTypeViewSet, basename="task-type")
router.register("products", ProductViewSet, basename="product")
router.register("scripts", ScriptViewSet, basename="script")

urlpatterns = [
    path("settings/", CompanySettingsView.as_view({"get": "retrieve_settings", "patch": "partial_update_settings"}),
         name="company-settings"),
    path("", include(router.urls)),
]
