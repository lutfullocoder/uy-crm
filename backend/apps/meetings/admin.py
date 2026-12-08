from django.contrib import admin

from .models import DayOff, Meeting, WorkSchedule


@admin.register(Meeting)
class MeetingAdmin(admin.ModelAdmin):
    list_display = ["id", "lead", "office_manager", "starts_at", "status"]
    list_filter = ["status", "office_manager"]
    raw_id_fields = ["lead"]


@admin.register(WorkSchedule)
class WorkScheduleAdmin(admin.ModelAdmin):
    list_display = ["office_manager", "weekday", "start_time", "end_time", "slot_minutes"]


admin.site.register(DayOff)
