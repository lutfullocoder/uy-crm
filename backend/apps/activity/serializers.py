from django.utils import timezone
from drf_spectacular.utils import PolymorphicProxySerializer, extend_schema_field
from rest_framework import serializers

from apps.accounts.models import User
from apps.configurator.models import TaskType
from apps.crm.models import Lead, LeadEvent
from apps.crm.serializers import UserRefSerializer

from .models import Note, NoteRevision, Task
from .services import DUE_PRESETS


class LeadRefSerializer(serializers.ModelSerializer):
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)

    class Meta:
        model = Lead
        fields = ["id", "contact_name"]


class TaskTypeRefSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskType
        fields = ["id", "name", "color"]


class TaskSerializer(serializers.ModelSerializer):
    lead = LeadRefSerializer(read_only=True)
    task_type = TaskTypeRefSerializer(read_only=True)
    responsible = UserRefSerializer(read_only=True)
    created_by = UserRefSerializer(read_only=True)
    completed_by = UserRefSerializer(read_only=True)
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = ["id", "lead", "task_type", "text", "due_at", "is_overdue", "responsible", "created_by",
                  "completed_at", "completed_by", "result", "created_at"]

    @extend_schema_field(serializers.BooleanField())
    def get_is_overdue(self, obj):
        return obj.completed_at is None and obj.due_at < timezone.now()


class TaskInputMixin(serializers.Serializer):
    task_type = serializers.PrimaryKeyRelatedField(queryset=TaskType.objects.all(), required=False,
                                                   allow_null=True)
    text = serializers.CharField(required=False, allow_blank=True)
    due_at = serializers.DateTimeField(required=False)
    due_preset = serializers.ChoiceField(DUE_PRESETS, required=False,
                                         help_text="due_at o'rniga: 15m, 1h, today, tomorrow, week")


class TaskCreateSerializer(TaskInputMixin):
    lead = serializers.IntegerField()
    responsible = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False)

    def validate(self, attrs):
        if "due_at" not in attrs and "due_preset" not in attrs:
            raise serializers.ValidationError({"due_at": "Muddatni kiriting yoki tez tugmani tanlang."})
        return attrs


class TaskBulkCreateSerializer(TaskInputMixin):
    leads = serializers.ListField(child=serializers.IntegerField(), allow_empty=False, max_length=1000)

    def validate(self, attrs):
        if "due_at" not in attrs and "due_preset" not in attrs:
            raise serializers.ValidationError({"due_at": "Muddatni kiriting yoki tez tugmani tanlang."})
        return attrs


class TaskUpdateSerializer(TaskInputMixin):
    responsible = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False)


class TaskCompleteSerializer(serializers.Serializer):
    result = serializers.CharField(allow_blank=True)


class TaskCompleteResponseSerializer(serializers.Serializer):
    task = TaskSerializer()
    lead_has_open_task = serializers.BooleanField(help_text="false bo'lsa — frontend yangi vazifa so'raydi")


class MoveTaskSerializer(TaskInputMixin):
    """Etapga o'tish oynasidagi vazifa."""

    def validate(self, attrs):
        if "due_at" not in attrs and "due_preset" not in attrs:
            raise serializers.ValidationError({"due_at": "Muddatni kiriting yoki tez tugmani tanlang."})
        return attrs


class NoteRevisionSerializer(serializers.ModelSerializer):
    edited_by = UserRefSerializer(read_only=True)

    class Meta:
        model = NoteRevision
        fields = ["text", "edited_by", "edited_at"]


class NoteSerializer(serializers.ModelSerializer):
    author = UserRefSerializer(read_only=True)
    mentions = UserRefSerializer(many=True, read_only=True)
    file_name = serializers.SerializerMethodField()
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = Note
        fields = ["id", "lead", "author", "kind", "text", "file_name", "file_url", "is_pinned", "mentions",
                  "created_at", "edited_at"]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_file_name(self, obj):
        return obj.attachment.name.rsplit("/", 1)[-1] if obj.attachment else None

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_file_url(self, obj):
        return f"/api/notes/{obj.id}/file/" if obj.attachment else None


class NoteCreateSerializer(serializers.Serializer):
    lead = serializers.IntegerField()
    text = serializers.CharField(required=False, allow_blank=True)
    attachment = serializers.FileField(required=False)
    mentions = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), many=True, required=False)
    is_pinned = serializers.BooleanField(required=False, default=False)


class NoteUpdateSerializer(serializers.Serializer):
    text = serializers.CharField(required=False, allow_blank=True)
    is_pinned = serializers.BooleanField(required=False)


class EventSerializer(serializers.ModelSerializer):
    actor = UserRefSerializer(read_only=True)
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = LeadEvent
        fields = ["id", "kind", "kind_display", "actor", "data", "created_at"]


class FeedItemSerializer(serializers.Serializer):
    type = serializers.ChoiceField(["event", "note", "task"])
    at = serializers.DateTimeField()
    data = serializers.SerializerMethodField(help_text="type ga qarab: event → Event, note → Note, task → Task")

    @extend_schema_field(PolymorphicProxySerializer(
        component_name="FeedData", serializers=[EventSerializer, NoteSerializer, TaskSerializer],
        resource_type_field_name=None))
    def get_data(self, obj):
        return obj["data"]


class FeedSerializer(serializers.Serializer):
    pinned = NoteSerializer(many=True)
    items = FeedItemSerializer(many=True)
    next_before = serializers.DateTimeField(allow_null=True)


class TaskCountsSerializer(serializers.Serializer):
    overdue = serializers.IntegerField()
    today = serializers.IntegerField()
    tomorrow = serializers.IntegerField()
    later = serializers.IntegerField()
    leads_without_task = serializers.IntegerField()
