from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.generics import GenericAPIView
from rest_framework.throttling import SimpleRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView

from apps.common.permissions import IsRop

from .models import Role, Team, User
from .serializers import (
    DeactivateSerializer, LoginResponseSerializer, LoginSerializer, TeamSerializer,
    UserSerializer, UserShortSerializer,
)


class LoginIpThrottle(SimpleRateThrottle):
    """Bitta IP'dan login urinishlari (muvaffaqiyatlisi ham sanaladi — oddiy va bashorat qilinadigan)."""

    scope = "login_ip"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class LoginUserThrottle(SimpleRateThrottle):
    """Bitta login nomiga urinishlar — turli IP'lardan terib topishga qarshi."""

    scope = "login_user"

    def get_cache_key(self, request, view):
        username = str(request.data.get("username", "")).strip().lower() if hasattr(request, "data") else ""
        return self.cache_format % {"scope": self.scope, "ident": username} if username else None


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [LoginIpThrottle, LoginUserThrottle]

    @extend_schema(responses=LoginResponseSerializer)
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)


class MeView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class UserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                  mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Xodimlar. To'liq boshqaruv — ROP. Boshqalar faqat faol xodimlarning qisqa ro'yxatini ko'radi.
    O'chirish yo'q: ishdan ketgan xodim `deactivate` qilinadi, tarix saqlanadi."""

    filterset_fields = ["role", "is_active", "team"]
    search_fields = ["username", "first_name", "last_name", "phone"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAuthenticated()]
        return [IsRop()]

    def get_queryset(self):
        qs = User.objects.select_related("team").order_by("id")
        if getattr(self.request.user, "role", None) != Role.ROP:
            qs = qs.filter(is_active=True)
        return qs

    def get_serializer_class(self):
        if getattr(self, "swagger_fake_view", False):
            return UserSerializer
        if getattr(self.request.user, "role", None) != Role.ROP:
            return UserShortSerializer
        return UserSerializer

    @extend_schema(request=DeactivateSerializer, responses=UserSerializer)
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def deactivate(self, request, pk=None):
        """Xodimni o'chiradi. `transfer_to` berilsa, uning lidlari shu xodimga o'tadi (TZ 3.5).
        Berilmasa lidlar 'taqsimlanmagan' bo'lib qoladi. Ofis menejerining kelajakdagi uchrashuvlari ham
        `transfer_to` ga o'tadi; u holda `transfer_to` majburiy."""
        from apps.crm.models import Lead
        from apps.crm.services import reassign_leads
        from apps.meetings.models import Meeting, MeetingStatus
        from apps.meetings.services import transfer_future_meetings

        user = self.get_object()
        if user == request.user:
            return Response({"detail": "O'zingizni o'chira olmaysiz."}, status=status.HTTP_400_BAD_REQUEST)
        ser = DeactivateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        target = ser.validated_data.get("transfer_to")
        field = "office_manager" if user.role == Role.OFFICE_MANAGER else "responsible"
        leads = Lead.objects.filter(**{field: user}, closed_at__isnull=True)
        has_meetings = Meeting.objects.filter(office_manager=user, status=MeetingStatus.SCHEDULED,
                                              starts_at__gte=timezone.now()).exists()
        if has_meetings and target is None:
            return Response({"transfer_to": "Ofis menejerining belgilangan uchrashuvlari bor — kimga o'tkazilsin?"},
                            status=status.HTTP_400_BAD_REQUEST)
        if target is not None:
            if target == user:
                return Response({"transfer_to": "Boshqa xodimni tanlang."}, status=status.HTTP_400_BAD_REQUEST)
            if field == "office_manager":
                transfer_future_meetings(user, target, request.user)
            reassign_leads(leads, target, request.user, as_office=field == "office_manager")
        elif field == "responsible":
            leads.update(responsible=None)
        user.is_active = False
        user.save(update_fields=["is_active"])
        return Response(UserSerializer(user).data)


class TeamViewSet(viewsets.ModelViewSet):
    queryset = Team.objects.order_by("name")
    serializer_class = TeamSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAuthenticated()]
        return [IsRop()]
