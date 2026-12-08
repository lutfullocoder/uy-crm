from rest_framework import serializers

from apps.accounts.models import Role, User
from apps.crm.serializers import UserRefSerializer

from .models import DayOff, Meeting, WorkSchedule


def office_managers():
    return User.objects.filter(role=Role.OFFICE_MANAGER)


class WorkScheduleSerializer(serializers.ModelSerializer):
    office_manager = serializers.PrimaryKeyRelatedField(queryset=office_managers())

    class Meta:
        model = WorkSchedule
        fields = ["id", "office_manager", "weekday", "start_time", "end_time", "slot_minutes"]

    def validate(self, attrs):
        get = lambda f: attrs.get(f, getattr(self.instance, f, None))  # noqa: E731
        start, end, slot = get("start_time"), get("end_time"), get("slot_minutes") or 60
        if end <= start:
            raise serializers.ValidationError({"end_time": "Tugash vaqti boshlanishidan keyin bo'lsin."})
        if not 10 <= slot <= 480:
            raise serializers.ValidationError({"slot_minutes": "10 dan 480 daqiqagacha."})
        overlap = WorkSchedule.objects.filter(office_manager=get("office_manager"), weekday=get("weekday"),
                                              start_time__lt=end, end_time__gt=start)
        if self.instance:
            overlap = overlap.exclude(pk=self.instance.pk)
        if overlap.exists():
            raise serializers.ValidationError({"start_time": "Shu kunda bu vaqt oralig'i allaqachon bor."})
        return attrs


class DayOffSerializer(serializers.ModelSerializer):
    office_manager = serializers.PrimaryKeyRelatedField(queryset=office_managers())

    class Meta:
        model = DayOff
        fields = ["id", "office_manager", "date", "reason"]


class MeetingLeadSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    contact_name = serializers.CharField(source="contact.full_name")
    phone = serializers.SerializerMethodField()
    operator = UserRefSerializer(source="responsible", allow_null=True)

    def get_phone(self, obj) -> str | None:
        phones = list(obj.contact.phones.all())
        primary = next((p for p in phones if p.is_primary), phones[0] if phones else None)
        return primary.phone if primary else None


class MeetingSerializer(serializers.ModelSerializer):
    """Kalendar kartasi (TZ 3.3): soat, mijoz ismi, telefon, operator, qisqa talab."""

    lead = MeetingLeadSerializer(read_only=True)
    office_manager = UserRefSerializer(read_only=True)
    booked_by = UserRefSerializer(read_only=True)
    status_changed_by = UserRefSerializer(read_only=True)

    class Meta:
        model = Meeting
        fields = ["id", "lead", "office_manager", "starts_at", "ends_at", "status", "summary", "booked_by",
                  "status_changed_at", "status_changed_by", "cancel_reason", "reschedule_count", "created_at"]


class MeetingCreateSerializer(serializers.Serializer):
    lead = serializers.IntegerField()
    office_manager = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField(required=False, help_text="Faqat outside_schedule=true bo'lsa")
    summary = serializers.CharField(required=False, allow_blank=True, max_length=300)
    outside_schedule = serializers.BooleanField(required=False, default=False,
                                                help_text="Jadvaldan tashqari (faqat ofis menejeri / ROP)")


class MoveMeetingSerializer(serializers.Serializer):
    """Etapga o'tish oynasidagi uchrashuv."""

    office_manager = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    starts_at = serializers.DateTimeField()
    summary = serializers.CharField(required=False, allow_blank=True, max_length=300)


class RescheduleSerializer(serializers.Serializer):
    starts_at = serializers.DateTimeField()
    office_manager = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False)
    ends_at = serializers.DateTimeField(required=False)
    outside_schedule = serializers.BooleanField(required=False, default=False)


class CancelSerializer(serializers.Serializer):
    reason = serializers.CharField(allow_blank=True)


class SlotSerializer(serializers.Serializer):
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    is_free = serializers.BooleanField()


class DaySlotsSerializer(serializers.Serializer):
    office_manager = UserRefSerializer()
    date = serializers.DateField()
    slots = SlotSerializer(many=True)
