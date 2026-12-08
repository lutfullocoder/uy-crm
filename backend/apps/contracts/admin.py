from django.contrib import admin

from .models import Contract, ContractTemplate, Payment, ScheduleItem


class ScheduleInline(admin.TabularInline):
    model = ScheduleItem
    extra = 0
    readonly_fields = ["paid_amount"]


@admin.register(Contract)
class ContractAdmin(admin.ModelAdmin):
    list_display = ["number", "client_name", "status", "price", "currency", "contract_date"]
    list_filter = ["status", "currency"]
    search_fields = ["number", "client_name"]
    raw_id_fields = ["sale", "lead"]
    inlines = [ScheduleInline]


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ["id", "contract", "amount", "currency", "paid_at", "status"]
    list_filter = ["status", "method"]
    raw_id_fields = ["contract"]


admin.site.register(ContractTemplate)
