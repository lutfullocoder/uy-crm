from django.contrib import admin

from .models import SalesPlan


@admin.register(SalesPlan)
class SalesPlanAdmin(admin.ModelAdmin):
    list_display = ["month", "user", "meetings", "sales", "revenue", "currency"]
    list_filter = ["month"]
