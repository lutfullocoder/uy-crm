from django.http import FileResponse, Http404
from django.utils.dateparse import parse_datetime
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import mixins, parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Role
from apps.configurator.services import hidden_field_codes
from apps.crm.models import EventKind
from apps.crm.services import annotate_state, visible_leads

from . import services
from .models import Note, Task
from .serializers import (
    EventSerializer, FeedSerializer, NoteCreateSerializer, NoteRevisionSerializer, NoteSerializer,
    NoteUpdateSerializer, TaskCompleteResponseSerializer, TaskCompleteSerializer, TaskCountsSerializer,
    TaskBulkCreateSerializer, TaskCreateSerializer, TaskSerializer, TaskUpdateSerializer,
)
from apps.crm.serializers import BulkResultSerializer

BUCKETS = ["overdue", "today", "tomorrow", "later", "open", "done"]


def _due(data: dict) -> dict:
    data = dict(data)
    preset = data.pop("due_preset", None)
    if preset and "due_at" not in data:
        data["due_at"] = services.resolve_due_preset(preset)
    return data


RESPONSIBLE_PARAM = OpenApiParameter("responsible", str, description="ROP uchun: 'all' yoki xodim id. "
                                     "Boshqalar uchun e'tiborsiz — doim o'zimniki")


@extend_schema_view(list=extend_schema(parameters=[
    OpenApiParameter("lead", int, description="Lid vazifalari (responsible e'tiborsiz qoladi)"),
    RESPONSIBLE_PARAM,
    OpenApiParameter("bucket", str, enum=BUCKETS),
    OpenApiParameter("due_from", OpenApiTypes.DATETIME, description="due_at >= (kalendar)"),
    OpenApiParameter("due_to", OpenApiTypes.DATETIME, description="due_at < (kalendar)"),
]))
class TaskViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Vazifalar. Ro'yxat sukut bo'yicha — o'zimning vazifalarim (ROP: ?responsible=all yoki id).
    ?bucket=overdue|today|tomorrow|later|open|done, ?lead=, ?due_from=, ?due_to= (kalendar uchun)."""

    serializer_class = TaskSerializer
    filter_backends = []  # filter_queryset o'zi yozilgan
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Task.objects.none()
        return services.visible_tasks(self.request.user).select_related(
            "lead__contact", "task_type", "responsible", "created_by", "completed_by")

    def filter_queryset(self, qs):
        p = self.request.query_params
        if self.action != "list":
            return qs
        if "lead" in p:
            qs = qs.filter(lead_id=self._int(p["lead"], "lead"))
        else:
            qs = self._by_responsible(qs)
        bucket = p.get("bucket")
        if bucket:
            if bucket not in BUCKETS:
                raise ValidationError({"bucket": f"Variantlar: {', '.join(BUCKETS)}"})
            qs = services.bucket_filter(qs, bucket)
        for key, lookup in (("due_from", "due_at__gte"), ("due_to", "due_at__lt")):
            if key in p:
                dt = parse_datetime(p[key])
                if dt is None:
                    raise ValidationError({key: "ISO sana-vaqt kerak, masalan 2026-12-08T00:00:00+05:00"})
                qs = qs.filter(**{lookup: dt})
        return qs.order_by("-completed_at" if bucket == "done" else "due_at", "id")

    def _by_responsible(self, qs):
        """Sukut — o'zimniki. ROP: ?responsible=all (hammasi) yoki xodim id."""
        resp = self.request.query_params.get("responsible")
        user = self.request.user
        if user.role == Role.ROP and resp == "all":
            return qs
        if user.role == Role.ROP and resp:
            return qs.filter(responsible_id=self._int(resp, "responsible"))
        return qs.filter(responsible=user)

    @staticmethod
    def _int(value, name):
        if not str(value).isdigit():
            raise ValidationError({name: "Butun son kerak."})
        return int(value)

    @extend_schema(request=TaskCreateSerializer, responses={201: TaskSerializer})
    def create(self, request):
        ser = TaskCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = _due(ser.validated_data)
        lead = services.lead_for(request.user, data.pop("lead"))
        task = services.create_task(lead, request.user, **data)
        return Response(TaskSerializer(task).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=TaskUpdateSerializer, responses=TaskSerializer)
    def partial_update(self, request, pk=None):
        task = self.get_object()
        ser = TaskUpdateSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        task = services.update_task(task, request.user, _due(ser.validated_data))
        return Response(TaskSerializer(task).data)

    @extend_schema(request=TaskCompleteSerializer, responses=TaskCompleteResponseSerializer)
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        task = self.get_object()
        ser = TaskCompleteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        task = services.complete_task(task, request.user, ser.validated_data["result"])
        return Response({"task": TaskSerializer(task).data,
                         "lead_has_open_task": services.lead_has_open_task(task.lead)})

    @extend_schema(request=TaskBulkCreateSerializer, responses=BulkResultSerializer)
    @action(detail=False, methods=["post"])
    def bulk(self, request):
        """Bir nechta lidga bir xil vazifa (lidlar ro'yxatidagi ommaviy amal)."""
        ser = TaskBulkCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = _due(ser.validated_data)
        ids = data.pop("leads")
        leads = visible_leads(request.user).filter(id__in=ids).select_related(
            "contact", "responsible", "office_manager").order_by("id")
        n, failed = services.bulk_create_tasks(leads, request.user, **data)
        return Response({"updated": n, "failed": failed})

    @extend_schema(parameters=[RESPONSIBLE_PARAM], responses=TaskCountsSerializer)
    @action(detail=False, methods=["get"])
    def counts(self, request):
        """Menyudagi qizil belgilar va vazifalar sahifasi uchun. Sukut — o'zimniki;
        ROP ?responsible=all|<id> bilan ro'yxatdagi tanlov bilan bir xil sonlarni oladi."""
        tasks = self._by_responsible(services.visible_tasks(request.user))
        data = {b: services.bucket_filter(tasks, b).count() for b in ("overdue", "today", "tomorrow", "later")}
        leads = annotate_state(visible_leads(request.user)).filter(closed_at__isnull=True, has_open_task=False)
        resp = request.query_params.get("responsible")
        if request.user.role == Role.ROP and resp and resp != "all":
            leads = leads.filter(responsible_id=self._int(resp, "responsible"))
        data["leads_without_task"] = leads.count()
        return Response(data)


@extend_schema_view(list=extend_schema(parameters=[
    OpenApiParameter("lead", int, required=True),
    OpenApiParameter("has_file", bool, description="Faqat fayli bor izohlar (lid kartasidagi Fayllar)")]))
class NoteViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Izohlar. O'chirish yo'q. ?lead= majburiy ro'yxat uchun."""

    serializer_class = NoteSerializer
    parser_classes = [parsers.JSONParser, parsers.MultiPartParser, parsers.FormParser]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Note.objects.none()
        qs = Note.objects.filter(lead__in=visible_leads(self.request.user)).select_related("author") \
            .prefetch_related("mentions")
        if self.action == "list":
            lead = self.request.query_params.get("lead", "")
            if not lead.isdigit():
                raise ValidationError({"lead": "Lid id kerak."})
            qs = qs.filter(lead_id=int(lead))
            if self.request.query_params.get("has_file") in ("1", "true"):
                qs = qs.exclude(attachment="")
        return qs

    @extend_schema(request={"multipart/form-data": NoteCreateSerializer, "application/json": NoteCreateSerializer},
                   responses={201: NoteSerializer})
    def create(self, request):
        ser = NoteCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        lead = services.lead_for(request.user, d["lead"])
        note = services.create_note(lead, request.user, text=d.get("text", ""), attachment=d.get("attachment"),
                                    mentions=d.get("mentions", []), is_pinned=d["is_pinned"])
        return Response(NoteSerializer(note).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=NoteUpdateSerializer, responses=NoteSerializer)
    def partial_update(self, request, pk=None):
        note = self.get_object()
        ser = NoteUpdateSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        if "text" in ser.validated_data:
            note = services.edit_note(note, request.user, ser.validated_data["text"])
        if "is_pinned" in ser.validated_data:
            note = services.set_pinned(note, ser.validated_data["is_pinned"])
        return Response(NoteSerializer(note).data)

    @extend_schema(responses=NoteRevisionSerializer(many=True))
    @action(detail=True, methods=["get"])
    def revisions(self, request, pk=None):
        return Response(NoteRevisionSerializer(self.get_object().revisions.select_related("edited_by"),
                                               many=True).data)

    @extend_schema(responses={(200, "application/octet-stream"): bytes})
    @action(detail=True, methods=["get"])
    def file(self, request, pk=None):
        """Fayl faqat lidni ko'ra oladigan xodimga beriladi (pasport, chek — maxfiy)."""
        note = self.get_object()
        if not note.attachment:
            raise Http404
        return FileResponse(note.attachment.open("rb"), as_attachment=note.kind not in ("image", "voice"),
                            filename=note.attachment.name.rsplit("/", 1)[-1])


FEED_HIDDEN_EVENTS = {EventKind.NOTE_ADDED, EventKind.TASK_CREATED}  # izoh va vazifa o'zi lentada chiqadi
FEED_FILTERS = ("notes", "tasks", "calls", "system")


class LeadFeedView(APIView):
    """Lid lentasi (TZ 12, o'rta qism): voqealar, izohlar, vazifalar — vaqt bo'yicha.
    Eng yangisidan boshlab `limit` ta; davomini ?before=<next_before> bilan oling.
    ?only=notes|tasks|calls|system — kartochka TZ 8 filtri (sukut: hammasi)."""

    @extend_schema(parameters=[OpenApiParameter("before", str), OpenApiParameter("limit", int),
                               OpenApiParameter("only", str, enum=list(FEED_FILTERS))],
                   responses=FeedSerializer)
    def get(self, request, pk):
        lead = services.lead_for(request.user, pk)
        limit = request.query_params.get("limit", "50")
        limit = min(int(limit), 200) if limit.isdigit() and int(limit) > 0 else 50
        before = request.query_params.get("before")
        before_dt = parse_datetime(before) if before else None
        if before and before_dt is None:
            raise ValidationError({"before": "ISO sana-vaqt kerak."})

        def page(qs, field):
            if before_dt:
                qs = qs.filter(**{f"{field}__lt": before_dt})
            return list(qs.order_by(f"-{field}", "-id")[:limit])

        events = lead.events.exclude(kind__in=FEED_HIDDEN_EVENTS)
        # Ofis kartochkasi maydonlarining o'zgarishi operatorga ko'rinmaydi (qiymati lentadan sizmasin).
        hidden = hidden_field_codes(request.user.role)
        if hidden:
            events = events.exclude(kind=EventKind.FIELD_CHANGED, data__field__in=[f"cf:{c}" for c in hidden])
        only = request.query_params.get("only") or ""
        if only and only not in FEED_FILTERS:
            raise ValidationError({"only": f"Quyidagilardan biri: {', '.join(FEED_FILTERS)}"})
        if only == "calls":
            events = events.filter(kind=EventKind.CALL)
        elif only == "system":
            events = events.exclude(kind=EventKind.CALL)
        events = page(events.select_related("actor"), "created_at") if only in ("", "calls", "system") else []
        notes = (page(lead.notes.select_related("author").prefetch_related("mentions"), "created_at")
                 if only in ("", "notes") else [])
        tasks = (page(lead.tasks.select_related("task_type", "responsible", "created_by", "completed_by",
                                                "lead__contact"), "created_at")
                 if only in ("", "tasks") else [])
        items = ([{"type": "event", "at": e.created_at, "data": EventSerializer(e).data} for e in events]
                 + [{"type": "note", "at": n.created_at, "data": NoteSerializer(n).data} for n in notes]
                 + [{"type": "task", "at": t.created_at, "data": TaskSerializer(t).data} for t in tasks])
        items.sort(key=lambda i: (i["at"], i["type"]), reverse=True)
        items = items[:limit]
        next_before = items[-1]["at"] if len(items) == limit else None
        pinned = lead.notes.filter(is_pinned=True).select_related("author").order_by("-created_at")
        return Response({"pinned": NoteSerializer(pinned, many=True).data, "items": items,
                         "next_before": next_before})
