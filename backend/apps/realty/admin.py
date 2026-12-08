from django.contrib import admin

from .models import Apartment, Booking, Building, Project, Sale


@admin.register(Apartment)
class ApartmentAdmin(admin.ModelAdmin):
    list_display = ["number", "building", "floor", "rooms", "area", "total_price", "currency", "status"]
    list_filter = ["building__project", "building", "status", "rooms"]
    search_fields = ["number"]


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ["id", "apartment", "lead", "amount", "expires_at", "status"]
    list_filter = ["status"]
    raw_id_fields = ["lead", "apartment"]


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    list_display = ["id", "apartment", "lead", "price", "discount_percent", "status"]
    list_filter = ["status"]
    raw_id_fields = ["lead", "apartment"]


admin.site.register(Project)
admin.site.register(Building)
