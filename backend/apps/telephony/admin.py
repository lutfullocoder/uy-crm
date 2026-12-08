from django.contrib import admin

from .models import Call


@admin.register(Call)
class CallAdmin(admin.ModelAdmin):
    list_display = ["started_at", "direction", "status", "phone", "user", "lead", "talk_seconds"]
    list_filter = ["direction", "status"]
    search_fields = ["phone", "external_id"]
    raw_id_fields = ["lead", "user"]
    readonly_fields = ["raw"]
