from django.contrib import admin

from .models import AdSpend, ExportLog


@admin.register(AdSpend)
class AdSpendAdmin(admin.ModelAdmin):
    list_display = ["month", "source", "campaign", "amount", "currency"]
    list_filter = ["month", "source"]


@admin.register(ExportLog)
class ExportLogAdmin(admin.ModelAdmin):
    list_display = ["created_at", "user", "report", "file_format", "ip"]
    list_filter = ["report"]
    readonly_fields = [f.name for f in ExportLog._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
