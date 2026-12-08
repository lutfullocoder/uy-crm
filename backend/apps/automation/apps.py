from django.apps import AppConfig


class AutomationConfig(AppConfig):
    name = "apps.automation"
    verbose_name = "Avtomatika"

    def ready(self):
        from apps.crm import services as crm

        from . import services

        if services.on_intake not in crm.INTAKE_HOOKS:
            crm.INTAKE_HOOKS.append(services.on_intake)
        if services.on_event not in crm.EVENT_HOOKS:
            crm.EVENT_HOOKS.append(services.on_event)
