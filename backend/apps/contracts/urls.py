from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ContractTemplateViewSet, ContractViewSet, PaymentViewSet

router = DefaultRouter()
router.register("contract-templates", ContractTemplateViewSet, basename="contract-template")
router.register("contracts", ContractViewSet, basename="contract")
router.register("payments", PaymentViewSet, basename="payment")

urlpatterns = [path("", include(router.urls))]
