from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import Team, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ["username", "get_full_name", "role", "team", "is_active"]
    list_filter = ["role", "is_active", "team"]
    fieldsets = BaseUserAdmin.fieldsets + (
        ("CRM", {"fields": ("role", "phone", "team", "telegram_chat_id", "accepts_leads", "pbx_extension")}),)


admin.site.register(Team)
