from django.contrib import admin

from .models import LeadForm, MetaLead, MetaPage

admin.site.register(LeadForm)


@admin.register(MetaPage)
class MetaPageAdmin(admin.ModelAdmin):
    list_display = ["name", "page_id", "is_active"]
    exclude = ["access_token"]


@admin.register(MetaLead)
class MetaLeadAdmin(admin.ModelAdmin):
    list_display = ["leadgen_id", "page_id", "status", "attempts", "created_at"]
    list_filter = ["status"]
    raw_id_fields = ["lead"]
