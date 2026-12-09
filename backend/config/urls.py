from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.accounts.urls")),
    path("api/config/", include("apps.configurator.urls")),
    path("api/", include("apps.activity.urls")),
    path("api/", include("apps.crm.urls")),
    path("api/", include("apps.meetings.urls")),
    path("api/realty/", include("apps.realty.urls")),
    path("api/", include("apps.automation.urls")),
    path("api/integrations/", include("apps.integrations.urls")),
    path("api/telephony/", include("apps.telephony.urls")),
    path("api/dashboard/", include("apps.dashboard.urls")),
    path("api/", include("apps.contracts.urls")),
    path("api/reports/", include("apps.reports.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]
