from django.contrib import admin

from .models import CustomField, Pipeline, Product, ReferenceItem, Script, Stage, Tag, TaskType


class StageInline(admin.TabularInline):
    model = Stage
    extra = 0
    fields = ["name", "color", "kind", "order", "is_active"]


@admin.register(Pipeline)
class PipelineAdmin(admin.ModelAdmin):
    list_display = ["name", "order", "is_active"]
    inlines = [StageInline]


@admin.register(CustomField)
class CustomFieldAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "field_type", "section", "group", "is_required", "order", "is_active"]
    list_filter = ["section", "field_type", "is_active"]


@admin.register(ReferenceItem)
class ReferenceItemAdmin(admin.ModelAdmin):
    list_display = ["name", "kind", "order", "is_active"]
    list_filter = ["kind", "is_active"]


admin.site.register(Tag)
admin.site.register(TaskType)
admin.site.register(Product)


@admin.register(Script)
class ScriptAdmin(admin.ModelAdmin):
    list_display = ["title", "stage", "order", "is_active"]
