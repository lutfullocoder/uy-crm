from decimal import Decimal

import pytest

from apps.configurator.models import Pipeline, Stage, StageKind


@pytest.fixture
def funnel(db):
    p = Pipeline.objects.create(name="Sotuv")
    return {
        "new": Stage.objects.create(pipeline=p, name="Yangi", order=0),
        "booked": Stage.objects.create(pipeline=p, name="Bron qildi", order=1, requirements=["booking"]),
        "won": Stage.objects.create(pipeline=p, name="Sotib oldi", order=2, kind=StageKind.WON,
                                    requirements=["sale"]),
    }


@pytest.fixture
def building(db):
    from apps.realty.models import Apartment, Building, Entrance, Project

    project = Project.objects.create(name="Test JK")
    b = Building.objects.create(project=project, name="A", floors=3)
    e = Entrance.objects.create(building=b, number=1)
    for floor in (1, 2, 3):
        for i, (rooms, area) in enumerate([(1, Decimal("40")), (2, Decimal("60"))], start=1):
            Apartment.objects.create(building=b, entrance=e, floor=floor, number=f"{floor}0{i}", rooms=rooms,
                                     area=area, price_per_m2=Decimal("1000"), total_price=area * 1000,
                                     currency="USD")
    return b


@pytest.fixture
def apt(building):
    return building.apartments.get(number="101")  # 40 m², 40 000 USD


@pytest.fixture
def lead_of(funnel, office):
    """Ofis menejeriga biriktirilgan lid."""
    from apps.crm.services import intake_lead

    def _make(phone="+998901234567", manager=None):
        lead = intake_lead(phone=phone)[0]
        lead.office_manager = manager or office
        lead.save(update_fields=["office_manager"])
        return lead
    return _make
