from django.contrib import admin

from .models import Note, Task


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ["id", "lead", "task_type", "due_at", "responsible", "completed_at"]
    list_filter = ["task_type", "completed_at"]
    raw_id_fields = ["lead"]


@admin.register(Note)
class NoteAdmin(admin.ModelAdmin):
    list_display = ["id", "lead", "author", "kind", "is_pinned", "created_at"]
    raw_id_fields = ["lead"]
