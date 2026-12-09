import pytest

from apps.configurator.models import Stage, Tag

pytestmark = pytest.mark.django_db


def test_everyone_reads_pipelines_with_active_stages(client_for, operator, pipeline):
    Stage.objects.filter(name="Aloqa").update(is_active=False)
    res = client_for(operator).get("/api/config/pipelines/")
    assert res.status_code == 200
    assert [s["name"] for s in res.data[0]["stages"]] == ["Yangi", "Uchrashuv"]


@pytest.mark.parametrize("role_fixture", ["operator", "office"])
def test_only_rop_changes_config(client_for, request, role_fixture, pipeline):
    c = client_for(request.getfixturevalue(role_fixture))
    # teg yaratish hammaga ochiq (lid kartasidagi "+ teg"), tahrirlash — ROP
    tag = c.post("/api/config/tags/", {"name": "Issiq"}, format="json")
    assert tag.status_code == 201
    assert c.patch(f"/api/config/tags/{tag.data['id']}/", {"name": "X"}, format="json").status_code == 403
    assert c.post("/api/config/stages/", {"pipeline": pipeline.id, "name": "X"}, format="json").status_code == 403
    assert c.post("/api/config/fields/", {"name": "X", "code": "x", "field_type": "text"},
                  format="json").status_code == 403


def test_rop_creates_stage_with_requirements(client_for, rop, pipeline, fields):
    res = client_for(rop).post("/api/config/stages/", {
        "pipeline": pipeline.id, "name": "Bron", "color": "#FFC861",
        "requirements": ["task", "task", "note"], "required_fields": [fields["budget"].id],
        "instruction": "Bron muddatini nazorat qiling",
    }, format="json")
    assert res.status_code == 201, res.data
    assert res.data["requirements"] == ["task", "note"]
    assert res.data["required_fields"] == [fields["budget"].id]


@pytest.mark.parametrize("payload,field", [
    ({"color": "qizil"}, "color"),
    ({"requirements": ["uchish"]}, "requirements"),
])
def test_stage_validation(client_for, rop, pipeline, payload, field):
    res = client_for(rop).post("/api/config/stages/", {"pipeline": pipeline.id, "name": "X", **payload},
                               format="json")
    assert res.status_code == 400 and field in res.data


def test_stage_cannot_move_to_other_pipeline(client_for, rop, pipeline):
    from apps.configurator.models import Pipeline
    other = Pipeline.objects.create(name="Boshqa")
    stage = pipeline.stages.first()
    res = client_for(rop).patch(f"/api/config/stages/{stage.id}/", {"pipeline": other.id}, format="json")
    assert res.status_code == 400


def test_reorder_stages(client_for, rop, pipeline):
    ids = list(pipeline.stages.order_by("order").values_list("id", flat=True))
    res = client_for(rop).post("/api/config/stages/reorder/",
                               {"ids": list(reversed(ids)), "pipeline": pipeline.id}, format="json")
    assert res.status_code == 204
    assert list(pipeline.stages.order_by("order").values_list("id", flat=True)) == list(reversed(ids))


def test_reorder_rejects_stage_from_other_pipeline(client_for, rop, pipeline):
    from apps.configurator.models import Pipeline
    foreign = Stage.objects.create(pipeline=Pipeline.objects.create(name="B"), name="Z")
    res = client_for(rop).post("/api/config/stages/reorder/",
                               {"ids": [foreign.id], "pipeline": pipeline.id}, format="json")
    assert res.status_code == 400


def test_stage_delete_is_blocked_archive_moves(client_for, rop, pipeline):
    c = client_for(rop)
    first, second, _ = pipeline.stages.order_by("order")
    assert c.delete(f"/api/config/stages/{first.id}/").status_code == 405
    res = c.post(f"/api/config/stages/{first.id}/archive/", {"move_to": second.id}, format="json")
    assert res.status_code == 200
    first.refresh_from_db()
    assert first.is_active is False  # ma'lumot bazada qoladi


def test_archive_needs_valid_target(client_for, rop, pipeline):
    c = client_for(rop)
    first = pipeline.stages.order_by("order").first()
    assert c.post(f"/api/config/stages/{first.id}/archive/", {"move_to": first.id}, format="json").status_code == 400


def test_cannot_archive_last_active_stage(client_for, rop, pipeline):
    a, b, c_ = pipeline.stages.order_by("order")
    client = client_for(rop)
    assert client.post(f"/api/config/stages/{a.id}/archive/", {"move_to": c_.id}, format="json").status_code == 200
    assert client.post(f"/api/config/stages/{b.id}/archive/", {"move_to": c_.id}, format="json").status_code == 200
    Stage.objects.filter(id=c_.id).update(is_active=True)
    # endi faqat c_ faol — uni o'chirib bo'lmaydi (move_to faol emas)
    assert client.post(f"/api/config/stages/{c_.id}/archive/", {"move_to": a.id}, format="json").status_code == 400


def test_tag_soft_delete_and_restore(client_for, rop, operator):
    tag = Tag.objects.create(name="Issiq")
    c = client_for(rop)
    assert c.delete(f"/api/config/tags/{tag.id}/").status_code == 204
    assert Tag.objects.filter(id=tag.id, is_active=False).exists()
    assert client_for(operator).get("/api/config/tags/").data == []
    assert len(c.get("/api/config/tags/?include_inactive=1").data) == 1
    assert c.patch(f"/api/config/tags/{tag.id}/", {"is_active": True}, format="json").status_code == 200


def test_operator_does_not_see_office_fields(client_for, operator, office, fields):
    op_codes = {f["code"] for f in client_for(operator).get("/api/config/fields/").data}
    of_codes = {f["code"] for f in client_for(office).get("/api/config/fields/").data}
    assert "age" not in op_codes and "age" in of_codes


def test_select_field_needs_options(client_for, rop):
    res = client_for(rop).post("/api/config/fields/", {"name": "Xona", "code": "xona", "field_type": "select"},
                               format="json")
    assert res.status_code == 400


def test_office_field_cannot_be_always_required(client_for, rop, fields):
    c = client_for(rop)
    res = c.post("/api/config/fields/", {"name": "Kasbi", "code": "kasb", "field_type": "text", "section": "office",
                                          "is_required": True}, format="json")
    assert res.status_code == 400 and "is_required" in res.data
    # Qisman yangilash ham tekshiriladi: mavjud ofis maydonini majburiy qilish va majburiyni ofisga ko'chirish
    assert c.patch(f"/api/config/fields/{fields['age'].id}/", {"is_required": True}, format="json").status_code == 400
    c.patch(f"/api/config/fields/{fields['budget'].id}/", {"is_required": True}, format="json")
    assert c.patch(f"/api/config/fields/{fields['budget'].id}/", {"section": "office"},
                   format="json").status_code == 400


def test_field_code_and_type_are_immutable(client_for, rop, fields):
    c = client_for(rop)
    fid = fields["budget"].id
    assert c.patch(f"/api/config/fields/{fid}/", {"code": "pul"}, format="json").status_code == 400
    assert c.patch(f"/api/config/fields/{fid}/", {"field_type": "text"}, format="json").status_code == 400
    assert c.patch(f"/api/config/fields/{fid}/", {"name": "Budjet ($)"}, format="json").status_code == 200


def test_reference_items_filter_by_kind(client_for, rop, operator):
    c = client_for(rop)
    c.post("/api/config/references/", {"kind": "source", "name": "Instagram"}, format="json")
    c.post("/api/config/references/", {"kind": "objection", "name": "Qimmat"}, format="json")
    dup = c.post("/api/config/references/", {"kind": "source", "name": "Instagram"}, format="json")
    assert dup.status_code == 400
    names = [r["name"] for r in client_for(operator).get("/api/config/references/?kind=source").data]
    assert names == ["Instagram"]
