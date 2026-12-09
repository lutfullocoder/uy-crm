from django.db.models import Count, Q
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Role, User
from apps.common.permissions import IsRop
from apps.configurator.models import StageKind

from . import services, telegram
from .models import Notification
from .serializers import (
    DistributeResultSerializer, DistributionStatusSerializer, NotificationSerializer, TelegramLinkSerializer,
    UnreadCountSerializer,
)


@extend_schema_view(list=extend_schema(parameters=[OpenApiParameter("unread", str, enum=["1"])]))
class NotificationViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Faqat o'z bildirishnomalari. ?unread=1 — o'qilmaganlar."""

    serializer_class = NotificationSerializer
    filter_backends = []

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notification.objects.none()
        qs = Notification.objects.filter(user=self.request.user)
        if self.request.query_params.get("unread") == "1":
            qs = qs.filter(read_at__isnull=True)
        return qs

    @extend_schema(request=None, responses=NotificationSerializer)
    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        n = self.get_object()
        if n.read_at is None:
            n.read_at = timezone.now()
            n.save(update_fields=["read_at"])
        return Response(NotificationSerializer(n).data)

    @extend_schema(request=None, responses=UnreadCountSerializer)
    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        self.get_queryset().filter(read_at__isnull=True).update(read_at=timezone.now())
        return Response({"unread": 0})

    @extend_schema(responses=UnreadCountSerializer)
    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        return Response({"unread": self.get_queryset().filter(read_at__isnull=True).count()})


class TelegramLinkView(APIView):
    """Xodim o'z Telegram'ini ulaydi: GET — havola, DELETE — uzish."""

    @extend_schema(responses=TelegramLinkSerializer)
    def get(self, request):
        return Response({"connected": bool(request.user.telegram_chat_id), "url": telegram.link_url(request.user)})

    @extend_schema(responses=TelegramLinkSerializer)
    def delete(self, request):
        User.objects.filter(pk=request.user.pk).update(telegram_chat_id="")
        return Response({"connected": False, "url": telegram.link_url(request.user)})


class DistributionView(APIView):
    """ROP: navbat holati va qo'lda taqsimlash (masalan, ish vaqtidan tashqarida zarur bo'lsa)."""

    permission_classes = [IsRop]

    @extend_schema(responses=DistributionStatusSerializer)
    def get(self, request):
        load = Count("leads", filter=Q(leads__closed_at__isnull=True, leads__stage__order=0,
                                       leads__stage__kind=StageKind.OPEN))
        ops = User.objects.filter(role=Role.OPERATOR, is_active=True).annotate(new_leads=load).order_by("id")
        return Response(DistributionStatusSerializer({
            "work_time": services.is_work_time(), "unassigned": services.unassigned_leads().count(),
            "operators": [{"id": u.id, "full_name": u.get_full_name() or u.username,
                           "accepts_leads": u.accepts_leads, "new_leads": u.new_leads,
                           "last_lead_assigned_at": u.last_lead_assigned_at} for u in ops],
        }).data)

    @extend_schema(request=None, responses=DistributeResultSerializer)
    def post(self, request):
        assigned = 0
        for lead in services.unassigned_leads().order_by("created_at")[:500]:
            if services.assign_lead(lead, force=True) is None:
                break
            assigned += 1
        return Response({"assigned": assigned, "unassigned": services.unassigned_leads().count()})
