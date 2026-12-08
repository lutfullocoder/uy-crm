from django.contrib import admin

from .models import Contact, ContactPhone, Lead, StageHistory


class PhoneInline(admin.TabularInline):
    model = ContactPhone
    extra = 0


@admin.register(Contact)
class ContactAdmin(admin.ModelAdmin):
    list_display = ["id", "full_name", "created_at"]
    search_fields = ["full_name", "phones__phone"]
    inlines = [PhoneInline]


class HistoryInline(admin.TabularInline):
    model = StageHistory
    extra = 0
    readonly_fields = ["from_stage", "to_stage", "changed_by", "changed_at", "seconds_in_previous", "note"]
    can_delete = False


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ["id", "contact", "stage", "responsible", "office_manager", "source", "created_at"]
    list_filter = ["pipeline", "stage", "quality", "source"]
    search_fields = ["contact__full_name", "contact__phones__phone"]
    raw_id_fields = ["contact"]
    inlines = [HistoryInline]
