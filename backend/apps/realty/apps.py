from django.apps import AppConfig


class RealtyConfig(AppConfig):
    name = "apps.realty"
    verbose_name = "Obyektlar va bron"

    def ready(self):
        from apps.crm import services as crm

        from . import services

        crm.REQUIREMENT_CHECKERS["booking"] = services.check_active_booking
        crm.REQUIREMENT_CHECKERS["sale"] = services.check_sale
        if services.create_from_move_dialog not in crm.PRE_MOVE_HOOKS:
            crm.PRE_MOVE_HOOKS.append(services.create_from_move_dialog)
