from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("ad-spend", views.AdSpendViewSet, basename="ad-spend")
router.register("exports", views.ExportLogViewSet, basename="export-log")

urlpatterns = [
    path("marketing/", views.MarketingReportView.as_view(), name="report-marketing"),
    path("portrait/", views.PortraitReportView.as_view(), name="report-portrait"),
    path("losses/", views.LossesReportView.as_view(), name="report-losses"),
    path("finance/", views.FinanceReportView.as_view(), name="report-finance"),
    path("kpi/", views.KpiReportView.as_view(), name="report-kpi"),
    path("forecast/", views.ForecastReportView.as_view(), name="report-forecast"),
    path("export/", views.ReportExportView.as_view(), name="report-export"),
    path("leads-export/", views.LeadsExportView.as_view(), name="report-leads-export"),
    path("", include(router.urls)),
]
