from rest_framework import serializers

from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "text", "lead", "read_at", "created_at"]


class UnreadCountSerializer(serializers.Serializer):
    unread = serializers.IntegerField()


class TelegramLinkSerializer(serializers.Serializer):
    connected = serializers.BooleanField()
    url = serializers.CharField(allow_null=True,
                                help_text="Botni ochib Start bosing — hisob ulanadi (24 soat amal qiladi)")


class OperatorQueueSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    full_name = serializers.CharField()
    accepts_leads = serializers.BooleanField()
    new_leads = serializers.IntegerField(help_text="Birinchi etapdagi ishlanmagan lidlar (yuklama)")
    last_lead_assigned_at = serializers.DateTimeField(allow_null=True)


class DistributionStatusSerializer(serializers.Serializer):
    work_time = serializers.BooleanField()
    unassigned = serializers.IntegerField()
    operators = OperatorQueueSerializer(many=True)


class DistributeResultSerializer(serializers.Serializer):
    assigned = serializers.IntegerField()
    unassigned = serializers.IntegerField()
