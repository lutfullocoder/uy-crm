from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """Standart 50 ta; `?page_size=` bilan 200 tagacha (kanban ustunlari uchun)."""

    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 200
