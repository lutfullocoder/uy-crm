from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.common.views import HealthView

urlpatterns = [
    path("api/health/", HealthView.as_view(), name="health"),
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
if settings.ADMIN_ENABLED:
    urlpatterns.append(path("admin/", admin.site.urls))
