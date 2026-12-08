from django.apps import AppConfig


class ActivityConfig(AppConfig):
    name = "apps.activity"
    verbose_name = "Faoliyat"

    def ready(self):
        from apps.crm import services as crm

        from . import services

        crm.REQUIREMENT_CHECKERS["task"] = services.check_open_task
        crm.REQUIREMENT_CHECKERS["note"] = services.check_note_in_stage
        if services.create_from_move_dialog not in crm.PRE_MOVE_HOOKS:
            crm.PRE_MOVE_HOOKS.append(services.create_from_move_dialog)
