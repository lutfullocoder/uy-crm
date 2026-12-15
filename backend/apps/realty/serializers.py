from decimal import Decimal

from rest_framework import serializers

from apps.configurator.models import Product
from apps.crm.serializers import UserRefSerializer

from .models import Apartment, Booking, Building, Entrance, Project, Sale, UnitStatus

MONEY = dict(max_digits=18, decimal_places=2)


class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ["id", "name", "address", "description", "order", "is_active"]


class EntranceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Entrance
        fields = ["id", "building", "number"]


class StatusCountsSerializer(serializers.Serializer):
    available = serializers.IntegerField()
    booked = serializers.IntegerField()
    sold = serializers.IntegerField()
    not_for_sale = serializers.IntegerField()
    total = serializers.IntegerField()


class BuildingSerializer(serializers.ModelSerializer):
    """Bloklar ro'yxati (TZ 6 'Uylar ko'rinishi'): qavat, bo'sh, bron, sotilgan soni."""

    counts = serializers.SerializerMethodField()

    class Meta:
        model = Building
        fields = ["id", "project", "name", "floors", "delivery_date", "order", "is_active", "counts"]

    def get_counts(self, obj) -> StatusCountsSerializer:
        keys = ["available", "booked", "sold", "not_for_sale"]
        data = {k: getattr(obj, f"n_{k}", 0) or 0 for k in keys}
        data["total"] = sum(data.values())
        return data


class ApartmentSerializer(serializers.ModelSerializer):
    building_name = serializers.CharField(source="building.name", read_only=True)
    project = serializers.IntegerField(source="building.project_id", read_only=True)
    entrance_number = serializers.IntegerField(source="entrance.number", read_only=True, allow_null=True)
    layout_url = serializers.SerializerMethodField()
    total_price = serializers.DecimalField(**MONEY, required=False, min_value=Decimal(0),
                                           help_text="Bo'sh qoldirilsa maydon × m² narxi")

    class Meta:
        model = Apartment
        fields = ["id", "project", "building", "building_name", "entrance", "entrance_number", "floor", "number",
                  "kind", "rooms", "area", "price_per_m2", "total_price", "currency", "renovation",
                  "delivery_date", "status", "layout_url", "updated_at"]
        read_only_fields = ["updated_at"]

    def get_layout_url(self, obj) -> str | None:
        return f"/api/realty/apartments/{obj.id}/layout/" if obj.layout else None

    def validate(self, attrs):
        get = lambda f: attrs.get(f, getattr(self.instance, f, None))  # noqa: E731
        entrance = get("entrance")
        if entrance is not None and entrance.building_id != get("building").id:
            raise serializers.ValidationError({"entrance": "Podyezd shu blokka tegishli emas."})
        if self.instance and "building" in attrs and attrs["building"] != self.instance.building:
            raise serializers.ValidationError({"building": "Kvartirani boshqa blokka ko'chirib bo'lmaydi."})
        status = attrs.get("status")
        if status is not None:
            current = self.instance.status if self.instance else UnitStatus.AVAILABLE
            allowed = {UnitStatus.AVAILABLE, UnitStatus.NOT_FOR_SALE}
            if status not in allowed or current not in allowed:
                raise serializers.ValidationError(
                    {"status": "Bron va sotuv holati faqat bron/sotuv orqali o'zgaradi."})
        if get("area") is not None and get("area") <= 0:
            raise serializers.ValidationError({"area": "Maydon 0 dan katta bo'lsin."})
        return attrs


class ChessDealSerializer(serializers.Serializer):
    type = serializers.ChoiceField(["booking", "sale"])
    id = serializers.IntegerField()
    can_open = serializers.BooleanField(help_text="false — boshqa xodimning mijozi, ism ko'rsatilmaydi")
    lead_id = serializers.IntegerField(allow_null=True)
    contact_name = serializers.CharField(allow_blank=True)
    expires_at = serializers.DateTimeField(allow_null=True, help_text="Faqat bron uchun")


class ChessUnitSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    number = serializers.CharField()
    entrance = serializers.IntegerField(allow_null=True)
    kind = serializers.CharField()
    rooms = serializers.IntegerField()
    area = serializers.DecimalField(max_digits=8, decimal_places=2)
    total_price = serializers.DecimalField(**MONEY)
    currency = serializers.CharField()
    status = serializers.CharField()
    matches = serializers.BooleanField(help_text="Filtrga mos keladimi (mos kelmaganini xira ko'rsating)")
    deal = ChessDealSerializer(allow_null=True, help_text="Faol bron yoki sotuv (bo'lmasa null)")


class ChessFloorSerializer(serializers.Serializer):
    floor = serializers.IntegerField()
    units = ChessUnitSerializer(many=True)


class ChessboardSerializer(serializers.Serializer):
    building = BuildingSerializer()
    counts = StatusCountsSerializer()
    floors = ChessFloorSerializer(many=True)


class InstallmentSerializer(serializers.Serializer):
    price = serializers.DecimalField(**MONEY)
    down_payment = serializers.DecimalField(**MONEY)
    down_payment_percent = serializers.DecimalField(max_digits=6, decimal_places=2)
    months = serializers.IntegerField()
    monthly = serializers.DecimalField(**MONEY)
    last_month = serializers.DecimalField(**MONEY)


class ApartmentRefSerializer(serializers.ModelSerializer):
    building_name = serializers.CharField(source="building.name")
    project_name = serializers.CharField(source="building.project.name")

    class Meta:
        model = Apartment
        fields = ["id", "project_name", "building_name", "floor", "number", "rooms", "area", "total_price",
                  "currency", "status"]


class DealBaseSerializer(serializers.ModelSerializer):
    apartment = ApartmentRefSerializer(read_only=True)
    lead_name = serializers.CharField(source="lead.contact.full_name", read_only=True)
    created_by = UserRefSerializer(read_only=True)
    cancel_requested_by = UserRefSerializer(read_only=True)
    cancelled_by = UserRefSerializer(read_only=True)


class BookingSerializer(DealBaseSerializer):
    class Meta:
        model = Booking
        fields = ["id", "apartment", "lead", "lead_name", "amount", "currency", "expires_at", "status",
                  "extended_count", "created_by", "created_at", "cancel_reason", "refund_amount",
                  "cancel_requested_at", "cancel_requested_by", "cancelled_at", "cancelled_by"]


class ProductRefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class SaleSerializer(DealBaseSerializer):
    apartment = ApartmentRefSerializer(read_only=True, allow_null=True)
    product = ProductRefSerializer(read_only=True, allow_null=True)
    subject = serializers.SerializerMethodField(help_text="Kvartira yoki mahsulot nomi")

    class Meta:
        model = Sale
        fields = ["id", "apartment", "product", "subject", "lead", "lead_name", "list_price", "price", "currency",
                  "discount_percent", "booking", "status", "created_by", "created_at", "cancel_reason",
                  "refund_amount", "cancel_requested_at", "cancel_requested_by", "cancelled_at", "cancelled_by"]

    def get_subject(self, obj) -> str:
        from .services import deal_subject

        return deal_subject(obj)


class BookingCreateSerializer(serializers.Serializer):
    lead = serializers.IntegerField()
    apartment = serializers.PrimaryKeyRelatedField(queryset=Apartment.objects.all())
    amount = serializers.DecimalField(**MONEY, min_value=Decimal("0.01"))
    days = serializers.IntegerField(required=False, min_value=1, max_value=90,
                                    help_text="Sukut: sozlamalardagi bron muddati")


class SaleSubjectMixin(serializers.Serializer):
    """Kvartira yoki mahsulot — aniq bittasi. Mahsulotda narx ixtiyoriy (sukut: mahsulot narxi)."""

    apartment = serializers.PrimaryKeyRelatedField(queryset=Apartment.objects.all(), required=False, allow_null=True)
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)
    price = serializers.DecimalField(**MONEY, min_value=Decimal("0.01"), required=False)

    def validate(self, attrs):
        apt, product = attrs.get("apartment"), attrs.get("product")
        if (apt is None) == (product is None):
            raise serializers.ValidationError({"product": "Kvartira yoki mahsulotdan bittasini tanlang."})
        if apt is not None and attrs.get("price") is None:
            raise serializers.ValidationError({"price": "Narxni kiriting."})
        return attrs


class SaleCreateSerializer(SaleSubjectMixin):
    lead = serializers.IntegerField()


class MoveBookingSerializer(serializers.Serializer):
    apartment = serializers.PrimaryKeyRelatedField(queryset=Apartment.objects.all())
    amount = serializers.DecimalField(**MONEY, min_value=Decimal("0.01"))
    days = serializers.IntegerField(required=False, min_value=1, max_value=90)


class MoveSaleSerializer(SaleSubjectMixin):
    pass


class ExtendSerializer(serializers.Serializer):
    days = serializers.IntegerField(min_value=1, max_value=90)


class CancelDealSerializer(serializers.Serializer):
    reason = serializers.CharField(allow_blank=True)
    refund_amount = serializers.DecimalField(**MONEY, required=False, allow_null=True)


class ImportResultSerializer(serializers.Serializer):
    created = serializers.IntegerField()
    updated = serializers.IntegerField()
    total_rows = serializers.IntegerField()
    dry_run = serializers.BooleanField()
    errors = serializers.ListField(child=serializers.DictField())


class ImportSerializer(serializers.Serializer):
    file = serializers.FileField()
    dry_run = serializers.BooleanField(required=False, default=False)


class LayoutUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
