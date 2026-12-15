from decimal import Decimal, InvalidOperation

from django.db.models import Count, Q
from django.http import FileResponse, Http404, HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import mixins, parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.activity.services import lead_for
from apps.common.permissions import IsRop, IsRopOrReadOnly

from . import excel, services
from .models import Apartment, Booking, Building, DealStatus, Entrance, Project, Sale, UnitStatus
from .serializers import (
    ApartmentSerializer, BookingCreateSerializer, BookingSerializer, BuildingSerializer, CancelDealSerializer,
    ChessboardSerializer, EntranceSerializer, ExtendSerializer, ImportResultSerializer, ImportSerializer,
    InstallmentSerializer, LayoutUploadSerializer, ProjectSerializer, SaleCreateSerializer, SaleSerializer,
)

LAYOUT_MAX_MB = 10
LAYOUT_TYPES = ("image/", "application/pdf")


def _dec_param(params, name):
    if name not in params:
        return None
    try:
        return Decimal(params[name])
    except InvalidOperation:
        raise ValidationError({name: "Son kerak."}) from None


def _counts_annotation():
    return {f"n_{s}": Count("apartments", filter=Q(apartments__status=s)) for s in UnitStatus.values}


def _active_deals(building, user) -> dict[int, dict]:
    """Shaxmatka popup'i uchun faol bron/sotuv. Lid va mijoz faqat lidni ko'ra oladigan xodimga beriladi."""
    from apps.crm.services import visible_leads

    visible = set(visible_leads(user).filter(
        Q(bookings__apartment__building=building, bookings__status=DealStatus.ACTIVE)
        | Q(sales__apartment__building=building, sales__status=DealStatus.ACTIVE)).values_list("id", flat=True))
    out: dict[int, dict] = {}
    for kind, model in (("booking", Booking), ("sale", Sale)):  # sotuv bronni bosib ketadi
        for d in model.objects.filter(apartment__building=building, status=DealStatus.ACTIVE) \
                .select_related("lead__contact"):
            can_open = d.lead_id in visible
            out[d.apartment_id] = {
                "type": kind, "id": d.id, "can_open": can_open,
                "lead_id": d.lead_id if can_open else None,
                "contact_name": d.lead.contact.full_name if can_open else "",
                "expires_at": getattr(d, "expires_at", None),
            }
    return out


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer
    permission_classes = [IsRopOrReadOnly]
    pagination_class = None
    queryset = Project.objects.all()

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])


class BuildingViewSet(viewsets.ModelViewSet):
    serializer_class = BuildingSerializer
    permission_classes = [IsRopOrReadOnly]
    pagination_class = None
    filterset_fields = ["project"]

    def get_queryset(self):
        return Building.objects.annotate(**_counts_annotation()).order_by("project", "order", "id")

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])

    @extend_schema(parameters=[OpenApiParameter(n, str) for n in (
        "rooms", "area_min", "area_max", "price_min", "price_max", "floor", "status", "kind")],
        responses=ChessboardSerializer)
    @action(detail=True, methods=["get"])
    def chessboard(self, request, pk=None):
        """Shaxmatka (TZ 6): qavatlar yuqoridan pastga, har qavatda kvartiralar.
        Filtrga mos kelmaganlar ham qaytadi (matches=false) — katakcha joyi o'zgarmasin."""
        services.expire_due_bookings()
        building = self.get_object()
        p = request.query_params
        rooms = [int(r) for r in p.get("rooms", "").split(",") if r.strip().isdigit()]
        area_min, area_max = _dec_param(p, "area_min"), _dec_param(p, "area_max")
        price_min, price_max = _dec_param(p, "price_min"), _dec_param(p, "price_max")
        floor = int(p["floor"]) if p.get("floor", "").lstrip("-").isdigit() else None
        statuses = set(p.get("status", "").split(",")) - {""}
        kind = p.get("kind")

        def matches(a):
            return ((not rooms or a.rooms in rooms) and (area_min is None or a.area >= area_min)
                    and (area_max is None or a.area <= area_max)
                    and (price_min is None or a.total_price >= price_min)
                    and (price_max is None or a.total_price <= price_max)
                    and (floor is None or a.floor == floor) and (not statuses or a.status in statuses)
                    and (not kind or a.kind == kind))

        deals = _active_deals(building, request.user)
        floors: dict[int, list] = {}
        for a in building.apartments.select_related("entrance").order_by("-floor", "entrance__number", "number"):
            floors.setdefault(a.floor, []).append({
                "id": a.id, "number": a.number, "entrance": a.entrance.number if a.entrance else None,
                "kind": a.kind, "rooms": a.rooms, "area": a.area, "total_price": a.total_price,
                "currency": a.currency, "status": a.status, "matches": matches(a), "deal": deals.get(a.id)})
        counts = BuildingSerializer().get_counts(building)
        data = {"building": building, "counts": counts,
                "floors": [{"floor": f, "units": u} for f, u in floors.items()]}
        return Response(ChessboardSerializer(data).data)


class EntranceViewSet(viewsets.ModelViewSet):
    serializer_class = EntranceSerializer
    permission_classes = [IsRopOrReadOnly]
    pagination_class = None
    filterset_fields = ["building"]
    queryset = Entrance.objects.all()


class ApartmentViewSet(viewsets.ModelViewSet):
    """Kvartiralar. Hamma ko'radi, faqat ROP qo'shadi va narxni o'zgartiradi (TZ 3.5).
    Filtr: ?project=&building=&floor=&rooms=1,2&status=&kind=&area_min=&area_max=&price_min=&price_max="""

    serializer_class = ApartmentSerializer
    permission_classes = [IsRopOrReadOnly]
    ordering_fields = ["total_price", "area", "floor", "price_per_m2"]

    def get_queryset(self):
        qs = Apartment.objects.select_related("building", "entrance")
        if self.action != "list":
            return qs
        p = self.request.query_params
        for key, field in (("project", "building__project_id"), ("building", "building_id"), ("floor", "floor")):
            if p.get(key, "").lstrip("-").isdigit():
                qs = qs.filter(**{field: int(p[key])})
        rooms = [int(r) for r in p.get("rooms", "").split(",") if r.strip().isdigit()]
        if rooms:
            qs = qs.filter(rooms__in=rooms)
        if p.get("status"):
            qs = qs.filter(status__in=p["status"].split(","))
        if p.get("kind"):
            qs = qs.filter(kind=p["kind"])
        for key, lookup in (("area_min", "area__gte"), ("area_max", "area__lte"),
                            ("price_min", "total_price__gte"), ("price_max", "total_price__lte")):
            value = _dec_param(p, key)
            if value is not None:
                qs = qs.filter(**{lookup: value})
        return qs.order_by("building", "-floor", "number")

    def perform_create(self, serializer):
        data = serializer.validated_data
        if data.get("total_price") is None:
            data["total_price"] = services.compute_total(data["area"], data["price_per_m2"])
        serializer.save()

    def perform_update(self, serializer):
        data = serializer.validated_data
        inst = serializer.instance
        if "total_price" not in data and ("area" in data or "price_per_m2" in data):
            data["total_price"] = services.compute_total(data.get("area", inst.area),
                                                         data.get("price_per_m2", inst.price_per_m2))
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        apt = self.get_object()
        if apt.bookings.exists() or apt.sales.exists():
            return Response({"detail": "Bron yoki sotuv tarixi bor kvartirani o'chirib bo'lmaydi. "
                                       "Holatini 'Sotuvda emas' qiling."}, status=status.HTTP_409_CONFLICT)
        return super().destroy(request, *args, **kwargs)

    @extend_schema(parameters=[OpenApiParameter("down_payment", str), OpenApiParameter("months", str)],
                   responses=InstallmentSerializer(many=True))
    @action(detail=True, methods=["get"], pagination_class=None, filter_backends=[])
    def installment(self, request, pk=None):
        """Bo'lib to'lash hisobi. Sukut: 30% boshlang'ich, 12/24/36 oy (TZ 13)."""
        apt = self.get_object()
        p = request.query_params
        down = _dec_param(p, "down_payment")
        if down is None:
            down = (apt.total_price * Decimal("0.3")).quantize(Decimal("0.01"))
        months = [int(m) for m in p.get("months", "12,24,36").split(",") if m.strip().isdigit()]
        if not months:
            raise ValidationError({"months": "Masalan: 12,24,36"})
        return Response([services.installment_plan(apt.total_price, down, m) for m in months])

    @extend_schema(methods=["GET"], responses={(200, "application/octet-stream"): bytes})
    @extend_schema(methods=["POST"], request={"multipart/form-data": LayoutUploadSerializer},
                   responses=ApartmentSerializer)
    @action(detail=True, methods=["get", "post"], parser_classes=[parsers.MultiPartParser])
    def layout(self, request, pk=None):
        apt = self.get_object()
        if request.method == "GET":
            if not apt.layout:
                raise Http404
            return FileResponse(apt.layout.open("rb"), filename=apt.layout.name.rsplit("/", 1)[-1])
        if request.user.role != "rop":
            return Response({"detail": "Planirovkani faqat ROP yuklaydi."}, status=status.HTTP_403_FORBIDDEN)
        ser = LayoutUploadSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        f = ser.validated_data["file"]
        if f.size > LAYOUT_MAX_MB * 1024 * 1024:
            raise ValidationError({"file": f"{LAYOUT_MAX_MB} MB dan katta bo'lmasin."})
        if not (f.content_type or "").startswith(LAYOUT_TYPES):
            raise ValidationError({"file": "Rasm yoki PDF yuklang."})
        apt.layout.save(f.name, f, save=True)
        return Response(ApartmentSerializer(apt).data)


class DealViewSetMixin:
    """Bron va sotuv uchun umumiy: bekor qilish so'rovi, ROP tasdig'i yoki rad etishi."""

    detail_serializer = None

    def _out(self, obj):
        return Response(self.detail_serializer(self.get_queryset().get(pk=obj.pk)).data)

    @extend_schema(request=CancelDealSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        ser = CancelDealSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = services.request_cancel(self.get_object(), request.user, reason=ser.validated_data["reason"],
                                      refund_amount=ser.validated_data.get("refund_amount"))
        return self._out(obj)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], url_path="approve-cancel")
    def approve_cancel(self, request, pk=None):
        return self._out(services.approve_cancel(self.get_object(), request.user))

    @extend_schema(request=None)
    @action(detail=True, methods=["post"], url_path="reject-cancel")
    def reject_cancel(self, request, pk=None):
        return self._out(services.reject_cancel(self.get_object(), request.user))

    def filter_queryset(self, qs):
        p = self.request.query_params
        for key in ("lead", "apartment"):
            if p.get(key, "").isdigit():
                qs = qs.filter(**{f"{key}_id": int(p[key])})
        if p.get("status"):
            if p["status"] not in DealStatus.values:
                raise ValidationError({"status": f"Variantlar: {', '.join(DealStatus.values)}"})
            qs = qs.filter(status=p["status"])
        if p.get("cancel_requested") == "1":
            qs = qs.filter(cancel_requested_at__isnull=False, status=DealStatus.ACTIVE)
        return qs


DEAL_LIST_PARAMS = extend_schema_view(list=extend_schema(parameters=[
    OpenApiParameter("lead", int), OpenApiParameter("apartment", int),
    OpenApiParameter("status", str, enum=list(DealStatus.values)),
    OpenApiParameter("cancel_requested", str, enum=["1"], description="Bekor qilish tasdig'ini kutayotganlar"),
]))


@DEAL_LIST_PARAMS
class BookingViewSet(DealViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Bronlar. ?lead=&apartment=&status=&cancel_requested=1 (ROP uchun tasdiq kutayotganlar)."""

    serializer_class = BookingSerializer
    detail_serializer = BookingSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Booking.objects.none()
        return services.visible_bookings(self.request.user).select_related(
            "apartment__building__project", "lead__contact", "created_by", "cancel_requested_by",
            "cancelled_by")

    def list(self, request, *args, **kwargs):
        services.expire_due_bookings()
        return super().list(request, *args, **kwargs)

    @extend_schema(request=BookingCreateSerializer, responses={201: BookingSerializer})
    def create(self, request):
        ser = BookingCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        lead = lead_for(request.user, d["lead"])
        booking = services.create_booking(d["apartment"], lead, request.user, amount=d["amount"], days=d.get("days"))
        return Response(BookingSerializer(self.get_queryset().get(pk=booking.pk)).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=ExtendSerializer, responses=BookingSerializer)
    @action(detail=True, methods=["post"])
    def extend(self, request, pk=None):
        ser = ExtendSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return self._out(services.extend_booking(self.get_object(), request.user, ser.validated_data["days"]))


@DEAL_LIST_PARAMS
class SaleViewSet(DealViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = SaleSerializer
    detail_serializer = SaleSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Sale.objects.none()
        return services.visible_sales(self.request.user).select_related(
            "apartment__building__project", "lead__contact", "created_by", "cancel_requested_by",
            "cancelled_by")

    @extend_schema(request=SaleCreateSerializer, responses={201: SaleSerializer})
    def create(self, request):
        ser = SaleCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        lead = lead_for(request.user, d["lead"])
        if d.get("title"):
            sale = services.create_free_sale(lead, request.user, title=d["title"], price=d["price"],
                                             currency=d.get("currency") or "UZS")
        else:
            sale = services.create_sale(d["apartment"], lead, request.user, price=d["price"])
        return Response(SaleSerializer(self.get_queryset().get(pk=sale.pk)).data, status=status.HTTP_201_CREATED)


class ImportTemplateView(APIView):
    permission_classes = [IsRop]

    @extend_schema(responses={(200, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"): bytes})
    def get(self, request):
        resp = HttpResponse(excel.template_bytes(),
                            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = 'attachment; filename="kvartiralar_shablon.xlsx"'
        return resp


class ImportView(APIView):
    """Excel'dan yuklash. Avval dry_run=true bilan tekshirib, keyin haqiqiy yuklash tavsiya qilinadi."""

    permission_classes = [IsRop]
    parser_classes = [parsers.MultiPartParser]

    @extend_schema(request={"multipart/form-data": ImportSerializer}, responses=ImportResultSerializer)
    def post(self, request):
        ser = ImportSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            result = excel.import_apartments(ser.validated_data["file"], dry_run=ser.validated_data["dry_run"])
        except ValueError as exc:
            raise ValidationError({"file": str(exc)}) from None
        code = status.HTTP_400_BAD_REQUEST if result["errors"] else status.HTTP_200_OK
        return Response(result, status=code)
