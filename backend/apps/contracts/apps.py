from django.apps import AppConfig


class ContractsConfig(AppConfig):
    name = "apps.contracts"
    verbose_name = "Shartnoma va to'lovlar"

    def ready(self):
        from apps.crm import services as crm

        from . import services

        if services.on_event not in crm.EVENT_HOOKS:
            crm.EVENT_HOOKS.append(services.on_event)
