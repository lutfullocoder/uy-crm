from rest_framework import serializers

from .models import Call


class CallSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    lead_name = serializers.SerializerMethodField()
    has_recording = serializers.SerializerMethodField()

    class Meta:
        model = Call
        fields = ["id", "direction", "status", "phone", "extension", "user", "user_name", "lead", "lead_name",
                  "started_at", "answered_at", "ended_at", "duration", "talk_seconds", "hangup_cause",
                  "has_recording"]
        read_only_fields = fields

    def get_user_name(self, obj) -> str:
        return str(obj.user) if obj.user_id else ""

    def get_lead_name(self, obj) -> str:
        return obj.lead.contact.full_name if obj.lead_id else ""

    def get_has_recording(self, obj) -> bool:
        return bool(obj.recording_url)


class OriginateSerializer(serializers.Serializer):
    lead = serializers.IntegerField()
    phone = serializers.CharField(required=False, allow_blank=True)


class OriginateResultSerializer(serializers.Serializer):
    phone = serializers.CharField()
    extension = serializers.CharField()


class RecordingSerializer(serializers.Serializer):
    url = serializers.URLField()
