from django.apps import AppConfig


class MeetingsConfig(AppConfig):
    name = "apps.meetings"
    verbose_name = "Uchrashuvlar"

    def ready(self):
        from apps.crm import services as crm

        from . import services

        crm.REQUIREMENT_CHECKERS["meeting"] = services.check_upcoming_meeting
        if services.create_from_move_dialog not in crm.PRE_MOVE_HOOKS:
            crm.PRE_MOVE_HOOKS.append(services.create_from_move_dialog)
