from datetime import datetime, timedelta

from django.utils import timezone
from django.utils.dateparse import parse_date
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import Role, User
from apps.activity.services import lead_for
from apps.common.permissions import IsRopOrReadOnly

from . import services
from .models import DayOff, Meeting, MeetingStatus, WorkSchedule
from .serializers import (
    CancelSerializer, DayOffSerializer, DaySlotsSerializer, MeetingCreateSerializer, MeetingSerializer,
    RescheduleSerializer, WorkScheduleSerializer,
)


def _date_param(params, name, default=None):
    raw = params.get(name)
    if raw is None:
        return default
    value = parse_date(raw)
    if value is None:
        raise ValidationError({name: "Sana YYYY-MM-DD ko'rinishida bo'lsin."})
    return value


def _day_bounds(day):
    start = timezone.make_aware(datetime.combine(day, datetime.min.time()))
    return start, start + timedelta(days=1)


class WorkScheduleViewSet(viewsets.ModelViewSet):
    """Ish jadvali. ROP kiritadi; hamma ko'radi (operator bo'sh vaqtni tanlashi uchun)."""

    serializer_class = WorkScheduleSerializer
    permission_classes = [IsRopOrReadOnly]
    filterset_fields = ["office_manager", "weekday"]
    pagination_class = None
    queryset = WorkSchedule.objects.select_related("office_manager")


class DayOffViewSet(viewsets.ModelViewSet):
    serializer_class = DayOffSerializer
    permission_classes = [IsRopOrReadOnly]
    filterset_fields = ["office_manager", "date"]
    pagination_class = None
    queryset = DayOff.objects.order_by("date")


class MeetingViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Uchrashuvlar kalendari. Ofis menejeri — o'zinikilar (sukut bo'yicha bugun),
    operator — o'z lidlariniki, ROP — hammasi. ?date= yoki ?date_from=&date_to=, ?office_manager=, ?status=, ?lead=."""

    serializer_class = MeetingSerializer
    pagination_class = None
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Meeting.objects.none()
        return services.visible_meetings(self.request.user).select_related(
            "lead__contact", "lead__responsible", "office_manager", "booked_by", "status_changed_by",
        ).prefetch_related("lead__contact__phones")

    @extend_schema(parameters=[
        OpenApiParameter("date", str), OpenApiParameter("date_from", str), OpenApiParameter("date_to", str),
        OpenApiParameter("office_manager", int), OpenApiParameter("status", str), OpenApiParameter("lead", int)])
    def list(self, request):
        p = request.query_params
        qs = self.get_queryset()
        if "lead" in p:
            if not p["lead"].isdigit():
                raise ValidationError({"lead": "Lid id kerak."})
            qs = qs.filter(lead_id=int(p["lead"])).order_by("-starts_at")
        else:
            day = _date_param(p, "date")
            date_from = _date_param(p, "date_from", day or timezone.localdate())
            date_to = _date_param(p, "date_to", date_from)
            if date_to < date_from or (date_to - date_from).days > 62:
                raise ValidationError({"date_to": "Oraliq 0–62 kun bo'lsin."})
            start, _ = _day_bounds(date_from)
            _, end = _day_bounds(date_to)
            qs = qs.filter(starts_at__gte=start, starts_at__lt=end)
        if p.get("office_manager", "").isdigit():
            qs = qs.filter(office_manager_id=int(p["office_manager"]))
        if p.get("status"):
            if p["status"] not in MeetingStatus.values:
                raise ValidationError({"status": f"Variantlar: {', '.join(MeetingStatus.values)}"})
            qs = qs.filter(status=p["status"])
        return Response(MeetingSerializer(qs, many=True).data)

    @extend_schema(request=MeetingCreateSerializer, responses={201: MeetingSerializer})
    def create(self, request):
        ser = MeetingCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = dict(ser.validated_data)
        lead = lead_for(request.user, d.pop("lead"))
        meeting = services.schedule_meeting(lead, request.user, **d)
        return Response(MeetingSerializer(self.get_queryset().get(pk=meeting.pk)).data,
                        status=status.HTTP_201_CREATED)

    def _done(self, meeting):
        return Response(MeetingSerializer(Meeting.objects.select_related(
            "lead__contact", "lead__responsible", "office_manager", "booked_by", "status_changed_by",
        ).get(pk=meeting.pk)).data)

    @extend_schema(request=None, responses=MeetingSerializer)
    @action(detail=True, methods=["post"])
    def arrived(self, request, pk=None):
        return self._done(services.mark_arrived(self.get_object(), request.user))

    @extend_schema(request=None, responses=MeetingSerializer)
    @action(detail=True, methods=["post"], url_path="no-show")
    def no_show(self, request, pk=None):
        return self._done(services.mark_no_show(self.get_object(), request.user))

    @extend_schema(request=RescheduleSerializer, responses=MeetingSerializer)
    @action(detail=True, methods=["post"])
    def reschedule(self, request, pk=None):
        ser = RescheduleSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return self._done(services.reschedule(self.get_object(), request.user, **ser.validated_data))

    @extend_schema(request=CancelSerializer, responses=MeetingSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        ser = CancelSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return self._done(services.cancel(self.get_object(), request.user, ser.validated_data["reason"]))

    @extend_schema(parameters=[OpenApiParameter("date", str, required=True), OpenApiParameter("days", int),
                               OpenApiParameter("office_manager", int)],
                   responses=DaySlotsSerializer(many=True))
    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def slots(self, request):
        """Bo'sh soatlar: operator uchrashuv belgilashda shu ro'yxatdan tanlaydi."""
        p = request.query_params
        day = _date_param(p, "date", timezone.localdate())
        days = int(p["days"]) if p.get("days", "").isdigit() else 1
        if not 1 <= days <= 14:
            raise ValidationError({"days": "1 dan 14 gacha."})
        managers = User.objects.filter(role=Role.OFFICE_MANAGER, is_active=True).order_by("id")
        if p.get("office_manager", "").isdigit():
            managers = managers.filter(id=int(p["office_manager"]))
        return Response(DaySlotsSerializer(services.slots_range(managers, day, days), many=True).data)
