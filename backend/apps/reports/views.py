"""Hisobotlar API. Hammasi faqat ROP uchun: kompaniya bo'yicha marketing, moliya va xodimlar ko'rsatkichlari."""
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsRop
from apps.configurator.models import CustomField
from apps.configurator.services import hidden_field_codes
from apps.crm import services as crm_services
from apps.crm.filters import LeadFilter
from apps.dashboard.services import build_scope

from . import services
from .export import FORMATS
from .leads_export import MAX_ROWS, leads_xlsx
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
    """Hisobotni Excel yoki PDF faylga yuklab olish. Faqat ROP; har yuklab olish eksport jurnaliga yoziladi."""

    permission_classes = [IsRop]

    @extend_schema(parameters=[ExportQuerySerializer], operation_id="reports_export",
                   responses={(200, content_type): OpenApiResponse(OpenApiTypes.BINARY, description="Fayl")
                              for content_type in (FORMATS["xlsx"][1], FORMATS["pdf"][1])})
    def get(self, request):
        d = _params(request, ExportQuerySerializer)
        scope = _scope(request, d)
        kind = d["report"]
        data = build_report(kind, scope, d)

        params = {k: (v.pk if hasattr(v, "pk") else str(v)) for k, v in d.items()}
        info = [("Davr", f"{scope.date_from:%d.%m.%Y} — {scope.date_to:%d.%m.%Y}"),
                ("Xodim", str(scope.user) if scope.user else "Hammasi"),
                ("Yuklab oldi", str(request.user))]
        info.append(("Voronka", d["pipeline"].name if d.get("pipeline") else "Barcha voronkalar"))
        if d.get("project"):
            info.append(("Loyiha", d["project"].name))
        render, content_type = FORMATS[d["file_format"]]
        content = render(kind, data, info)
        ExportLog.objects.create(user=request.user, report=kind, file_format=d["file_format"], params=params,
                                 ip=request.META.get("REMOTE_ADDR") or None)
        name = f"{kind}_{scope.date_from:%Y%m%d}_{scope.date_to:%Y%m%d}.{d['file_format']}"
        response = HttpResponse(content, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{name}"'
        return response


class LeadsExportView(APIView):
    """Lidlar ro'yxatini Excel'ga yuklab olish — lidlar sahifasidagi filtrlar bilan (q, stage, source, tag…).
    Faqat ROP: faylda telefon raqamlari bor. Har yuklab olish eksport jurnaliga yoziladi."""

    permission_classes = [IsRop]

    @extend_schema(operation_id="reports_leads_export", filters=False,
                   parameters=[OpenApiParameter("q", str,
                                                description="Lidlar ro'yxatidagi filtrlarning hammasi qabul qilinadi")],
                   responses={(200, FORMATS["xlsx"][1]): OpenApiResponse(OpenApiTypes.BINARY, description="Fayl")})
    def get(self, request):
        qs = crm_services.annotate_state(crm_services.visible_leads(request.user))
        flt = LeadFilter(request.query_params, queryset=qs, request=request)
        if not flt.is_valid():
            raise ValidationError(flt.errors)
        qs = (flt.qs.select_related("contact", "stage", "responsible", "office_manager", "source", "loss_reason")
              .prefetch_related("tags", "contact__phones").order_by("-created_at", "-id"))
        count = qs.count()
        if count > MAX_ROWS:
            raise ValidationError(
                {"detail": f"{count} ta lid — bitta faylga ko'pi bilan {MAX_ROWS}. Filtrni toraytiring."})
        fields = list(CustomField.objects.filter(is_active=True)
                      .exclude(code__in=hidden_field_codes(request.user.role)).order_by("section", "order", "id"))
        params = {k: request.query_params.getlist(k) if len(request.query_params.getlist(k)) > 1 else v
                  for k, v in request.query_params.items()}
        info = [("Lidlar soni", str(count)),
                ("Filtrlar", ", ".join(f"{k}={v}" for k, v in params.items()) or "Yo'q"),
                ("Yuklab oldi", str(request.user))]
        content = leads_xlsx(qs, fields, info)
        ExportLog.objects.create(user=request.user, report=ReportKind.LEADS, file_format="xlsx", params=params,
                                 ip=request.META.get("REMOTE_ADDR") or None)
        response = HttpResponse(content, content_type=FORMATS["xlsx"][1])
        response["Content-Disposition"] = f'attachment; filename="lidlar_{timezone.localdate():%Y%m%d}.xlsx"'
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
