"""Hisobotlar API. Hammasi faqat ROP uchun: kompaniya bo'yicha marketing, moliya va xodimlar ko'rsatkichlari."""
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsRop
from apps.dashboard.services import build_scope

from . import services
from .export import to_xlsx
from .models import AdSpend, ExportLog, ReportKind
from .serializers import (AdSpendSerializer, ExportLogSerializer, ExportQuerySerializer, FinanceReportSerializer,
                          ForecastReportSerializer, KpiRowSerializer, LossesReportSerializer,
                          MarketingQuerySerializer, MarketingReportSerializer, PortraitQuerySerializer,
                          PortraitReportSerializer, ReportQuerySerializer)


def _params(request, serializer_class) -> dict:
    q = serializer_class(data=request.query_params)
    q.is_valid(raise_exception=True)
    return q.validated_data


def _scope(request, d: dict):
    project = d.get("project")
    return build_scope(request.user, period=d["period"], date_from=d.get("date_from"), date_to=d.get("date_to"),
                       user=d.get("user"), pipeline=d.get("pipeline"), project_id=project.id if project else None)


def build_report(kind: str, scope, d: dict):
    if kind == ReportKind.MARKETING:
        return services.marketing(scope, d.get("group_by", "source"))
    if kind == ReportKind.PORTRAIT:
        return services.portrait(scope, d.get("basis", "leads"))
    return {ReportKind.LOSSES: services.losses, ReportKind.FINANCE: services.finance,
            ReportKind.KPI: services.kpi, ReportKind.FORECAST: services.forecast}[kind](scope)


class _ReportView(APIView):
    permission_classes = [IsRop]
    kind: str = ""
    query_serializer = ReportQuerySerializer
    response_serializer = None
    many = False

    def get(self, request):
        d = _params(request, self.query_serializer)
        data = build_report(self.kind, _scope(request, d), d)
        return Response(self.response_serializer(data, many=self.many).data)


def _report_view(kind, query, response, many=False, doc=""):
    def get(self, request):  # har sinfga alohida funksiya — sxema bezagi bir-birini bosib ketmasin
        return _ReportView.get(self, request)

    get = extend_schema(parameters=[query], responses=response(many=many) if many else response,
                        operation_id=f"reports_{kind}")(get)
    return type(f"{kind.title()}ReportView", (_ReportView,), {
        "kind": kind, "query_serializer": query, "response_serializer": response, "many": many, "__doc__": doc,
        "get": get})


MarketingReportView = _report_view(
    ReportKind.MARKETING, MarketingQuerySerializer, MarketingReportSerializer,
    doc="Manba/kampaniya bo'yicha lid, sifatli lid, uchrashuv, sotuv va lid narxi (reklama xarajatidan).")
PortraitReportView = _report_view(
    ReportKind.PORTRAIT, PortraitQuerySerializer, PortraitReportSerializer,
    doc="Mijoz portreti: manba va qo'shimcha maydonlar bo'yicha taqsimot; sotib olganlar uchun kvartiralar.")
LossesReportView = _report_view(
    ReportKind.LOSSES, ReportQuerySerializer, LossesReportSerializer,
    doc="Yo'qotishlar: sabab, etap, xodim, manba va sabab × etap.")
FinanceReportView = _report_view(
    ReportKind.FINANCE, ReportQuerySerializer, FinanceReportSerializer,
    doc="Moliya: tushum (oy, usul), kutilgan to'lovlar, qarz yoshi, qarzdorlar. Valyuta bo'yicha alohida.")
KpiReportView = _report_view(
    ReportKind.KPI, ReportQuerySerializer, KpiRowSerializer, many=True,
    doc="Xodimlar KPI: reja va fakt (uchrashuv, sotuv, summa).")
ForecastReportView = _report_view(
    ReportKind.FORECAST, ReportQuerySerializer, ForecastReportSerializer,
    doc="Sotuv prognozi: ochiq bitimlar summasi × etapdan sotuvgacha yetish ehtimoli.")


class ReportExportView(APIView):
    """Hisobotni Excel faylga yuklab olish. Faqat ROP; har yuklab olish eksport jurnaliga yoziladi."""

    permission_classes = [IsRop]

    @extend_schema(parameters=[ExportQuerySerializer], operation_id="reports_export",
                   responses={(200, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"):
                              OpenApiResponse(OpenApiTypes.BINARY, description="Excel fayl")})
    def get(self, request):
        d = _params(request, ExportQuerySerializer)
        scope = _scope(request, d)
        kind = d["report"]
        data = build_report(kind, scope, d)

        params = {k: (v.pk if hasattr(v, "pk") else str(v)) for k, v in d.items()}
        info = [("Davr", f"{scope.date_from:%d.%m.%Y} — {scope.date_to:%d.%m.%Y}"),
                ("Xodim", str(scope.user) if scope.user else "Hammasi"),
                ("Yuklab oldi", str(request.user))]
        if d.get("project"):
            info.append(("Loyiha", d["project"].name))
        content = to_xlsx(kind, data, info)
        ExportLog.objects.create(user=request.user, report=kind, file_format=d["file_format"], params=params,
                                 ip=request.META.get("REMOTE_ADDR") or None)
        name = f"{kind}_{scope.date_from:%Y%m%d}_{scope.date_to:%Y%m%d}.xlsx"
        response = HttpResponse(content,
                                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        response["Content-Disposition"] = f'attachment; filename="{name}"'
        return response


class AdSpendViewSet(viewsets.ModelViewSet):
    """Oylik reklama xarajati (lid narxi hisobi uchun). Faqat ROP."""

    serializer_class = AdSpendSerializer
    permission_classes = [IsRop]
    filterset_fields = ["month", "source", "currency"]
    queryset = AdSpend.objects.select_related("source")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class ExportLogViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Eksport jurnali: kim qaysi hisobotni qachon yuklab oldi. Faqat o'qish, faqat ROP."""

    serializer_class = ExportLogSerializer
    permission_classes = [IsRop]
    filterset_fields = ["report", "user"]
    queryset = ExportLog.objects.select_related("user")
