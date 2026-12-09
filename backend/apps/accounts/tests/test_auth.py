import pytest

from apps.accounts.models import Role, User

pytestmark = pytest.mark.django_db


def test_login_returns_tokens_and_role(client_for, make_user):
    make_user(username="dilnoza", role=Role.OPERATOR)
    res = client_for().post("/api/auth/login/", {"username": "dilnoza", "password": "Parol-12345"}, format="json")
    assert res.status_code == 200
    assert {"access", "refresh"} <= res.data.keys()
    assert res.data["user"]["role"] == "operator"
    assert "password" not in res.data["user"]


def test_login_wrong_password(client_for, make_user):
    make_user(username="dilnoza")
    res = client_for().post("/api/auth/login/", {"username": "dilnoza", "password": "xato"}, format="json")
    assert res.status_code == 401


def test_deactivated_user_cannot_login(client_for, make_user):
    make_user(username="ketgan", is_active=False)
    res = client_for().post("/api/auth/login/", {"username": "ketgan", "password": "Parol-12345"}, format="json")
    assert res.status_code == 401


def test_jwt_token_works_for_me(client_for, make_user):
    make_user(username="aziz", role=Role.OFFICE_MANAGER)
    c = client_for()
    token = c.post("/api/auth/login/", {"username": "aziz", "password": "Parol-12345"}, format="json").data["access"]
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    res = c.get("/api/auth/me/")
    assert res.status_code == 200 and res.data["role"] == "office_manager"


def test_anonymous_is_rejected(client_for):
    assert client_for().get("/api/users/").status_code == 401
    assert client_for().get("/api/config/pipelines/").status_code == 401


def test_rop_creates_user_with_hashed_password(client_for, rop):
    res = client_for(rop).post("/api/users/", {
        "username": "yangi", "first_name": "Ali", "role": "operator", "password": "Kuchli-parol-77",
    }, format="json")
    assert res.status_code == 201, res.data
    user = User.objects.get(username="yangi")
    assert user.password != "Kuchli-parol-77" and user.check_password("Kuchli-parol-77")


def test_create_user_requires_password(client_for, rop):
    res = client_for(rop).post("/api/users/", {"username": "yangi", "role": "operator"}, format="json")
    assert res.status_code == 400


@pytest.mark.parametrize("role_fixture", ["operator", "office"])
def test_non_rop_cannot_manage_users(client_for, request, role_fixture, make_user):
    user = request.getfixturevalue(role_fixture)
    other = make_user()
    c = client_for(user)
    assert c.post("/api/users/", {"username": "x", "password": "Kuchli-parol-77"}, format="json").status_code == 403
    assert c.patch(f"/api/users/{other.id}/", {"role": "rop"}, format="json").status_code == 403
    assert c.post(f"/api/users/{other.id}/deactivate/").status_code == 403


def test_operator_cannot_promote_self(client_for, operator):
    res = client_for(operator).patch(f"/api/users/{operator.id}/", {"role": "rop"}, format="json")
    assert res.status_code == 403
    operator.refresh_from_db()
    assert operator.role == Role.OPERATOR


def test_non_rop_sees_short_active_list(client_for, operator, make_user):
    make_user(role=Role.OFFICE_MANAGER, phone="+998901112233")
    make_user(is_active=False)
    res = client_for(operator).get("/api/users/")
    assert res.status_code == 200
    rows = res.data["results"]
    assert all(set(r) == {"id", "full_name", "role"} for r in rows)
    assert len(rows) == 2  # operatorning o'zi + ofis menejeri, o'chirilgani yo'q


def test_rop_deactivates_user_but_not_self(client_for, rop, operator):
    c = client_for(rop)
    assert c.post(f"/api/users/{operator.id}/deactivate/").status_code == 200
    operator.refresh_from_db()
    assert operator.is_active is False
    assert c.post(f"/api/users/{rop.id}/deactivate/").status_code == 400


def test_users_cannot_be_hard_deleted(client_for, rop, operator):
    assert client_for(rop).delete(f"/api/users/{operator.id}/").status_code == 405


def test_login_attempts_limited_per_username(client_for, make_user, settings):
    make_user(username="dilnoza")
    rates = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK,
                               "DEFAULT_THROTTLE_RATES": {**rates, "login_user": "3/hour", "login_ip": "100/min"}}
    from rest_framework.throttling import SimpleRateThrottle

    SimpleRateThrottle.THROTTLE_RATES = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
    try:
        for _ in range(3):
            res = client_for().post("/api/auth/login/", {"username": "Dilnoza", "password": "xato"}, format="json")
            assert res.status_code == 401
        res = client_for().post("/api/auth/login/", {"username": "dilnoza", "password": "Parol-12345"}, format="json")
        assert res.status_code == 429  # to'g'ri parol bilan ham — urinishlar tugadi
        # boshqa foydalanuvchiga ta'sir qilmaydi
        make_user(username="aziz")
        res = client_for().post("/api/auth/login/", {"username": "aziz", "password": "Parol-12345"}, format="json")
        assert res.status_code == 200
    finally:
        SimpleRateThrottle.THROTTLE_RATES = rates


def test_login_attempts_limited_per_ip(client_for, make_user):
    for i in range(10):
        client_for().post("/api/auth/login/", {"username": f"u{i}", "password": "xato"}, format="json")
    res = client_for().post("/api/auth/login/", {"username": "boshqa", "password": "xato"}, format="json")
    assert res.status_code == 429


def test_health_is_public_and_checks_db(client):
    res = client.get("/api/health/")
    assert res.status_code == 200 and res.json() == {"ok": True, "db": True, "cache": True}
