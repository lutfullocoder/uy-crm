from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsRopOrReadOnly

from . import services
from .models import SalesPlan
from .serializers import DashboardQuerySerializer, DashboardSerializer, SalesPlanSerializer, StaffRowSerializer


def _scope(request) -> services.Scope:
    q = DashboardQuerySerializer(data=request.query_params)
    q.is_valid(raise_exception=True)
    d = q.validated_data
    project = d.get("project")
    return services.build_scope(request.user, period=d["period"], date_from=d.get("date_from"),
                                date_to=d.get("date_to"), user=d.get("user"), pipeline=d.get("pipeline"),
                                project_id=project.id if project else None)


class DashboardView(APIView):
    """TZ 5: bitta ekranda lidlar, vazifalar, qo'ng'iroqlar, voronka, sotuv (reja/fakt) va yo'qotishlar.
    Operator va ofis menejeri faqat o'z ko'rsatkichini ko'radi; ROP hammasini yoki ?user= bo'yicha."""

    @extend_schema(parameters=[DashboardQuerySerializer], responses=DashboardSerializer)
    def get(self, request):
        return Response(DashboardSerializer(services.dashboard(_scope(request))).data)


class StaffRatingView(APIView):
    """Xodimlar reytingi (TZ 5 'Xodimlar', KPI). Operator/ofis menejeri faqat o'z qatorini oladi."""

    @extend_schema(parameters=[DashboardQuerySerializer], responses=StaffRowSerializer(many=True))
    def get(self, request):
        return Response(StaffRowSerializer(services.staff_rating(_scope(request)), many=True).data)


class SalesPlanViewSet(viewsets.ModelViewSet):
    """Oylik reja. ROP qo'yadi; xodim o'z rejasini va kompaniya rejasini ko'radi."""

    serializer_class = SalesPlanSerializer
    permission_classes = [IsRopOrReadOnly]
    filterset_fields = ["month", "user"]

    queryset = SalesPlan.objects.none()

    def get_queryset(self):
        qs = SalesPlan.objects.select_related("user")
        if getattr(self, "swagger_fake_view", False):
            return qs.none()
        if not self.request.user.is_rop:
            qs = qs.filter(Q(user=self.request.user) | Q(user__isnull=True))
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)
