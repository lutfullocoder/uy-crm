from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.generics import GenericAPIView
from rest_framework_simplejwt.views import TokenObtainPairView

from apps.common.permissions import IsRop

from .models import Role, Team, User
from .serializers import LoginSerializer, TeamSerializer, UserSerializer, UserShortSerializer


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer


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

    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        user = self.get_object()
        if user == request.user:
            return Response({"detail": "O'zingizni o'chira olmaysiz."}, status=status.HTTP_400_BAD_REQUEST)
        user.is_active = False
        user.save(update_fields=["is_active"])
        # Lid va uchrashuvlarni boshqa xodimga o'tkazish crm/meetings modullarida qo'shiladi.
        return Response(UserSerializer(user).data)


class TeamViewSet(viewsets.ModelViewSet):
    queryset = Team.objects.order_by("name")
    serializer_class = TeamSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAuthenticated()]
        return [IsRop()]
