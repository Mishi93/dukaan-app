import os
import tempfile
import uuid

import pytest
from fastapi.testclient import TestClient

# Use a throwaway DB per test run, set before the app is imported.
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"

from app.main import app  # noqa: E402


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def hdr(token):
    return {"Authorization": f"Bearer {token}"}


def register(client):
    r = client.post("/auth/register")
    assert r.status_code == 200
    return r.json()


def change(table="customers", id=None, data=None, ts=1000, deleted=False):
    return {
        "table": table,
        "id": id or str(uuid.uuid4()),
        "data": data if data is not None else {"name": "Ahmed", "balance": 1500},
        "updated_at": ts,
        "deleted": deleted,
    }


def test_register_login_roundtrip(client):
    shop = register(client)
    r = client.post("/auth/login", json={"recovery_code": shop["recovery_code"]})
    assert r.status_code == 200
    assert r.json()["shop_id"] == shop["shop_id"]
    # lowercase / spaced input still works
    r = client.post("/auth/login", json={"recovery_code": shop["recovery_code"].lower()})
    assert r.status_code == 200


def test_login_rejects_wrong_code(client):
    shop = register(client)
    bad = shop["shop_id"] + "-AAAA-AAAA-AAAA-AAAA"
    assert client.post("/auth/login", json={"recovery_code": bad}).status_code == 401
    assert client.post("/auth/login", json={"recovery_code": "nope"}).status_code == 401


def test_requires_token(client):
    assert client.get("/sync/pull").status_code == 401
    assert client.get("/sync/pull", headers=hdr("garbage")).status_code == 401


def test_push_then_pull_on_new_device(client):
    shop = register(client)
    ch = change()
    r = client.post("/sync/push", json={"changes": [ch]}, headers=hdr(shop["token"]))
    assert r.json() == {"applied": 1, "ignored": 0, "cursor": 1}

    # "new phone": log in with the recovery code, pull everything
    tok = client.post("/auth/login", json={"recovery_code": shop["recovery_code"]}).json()["token"]
    pulled = client.get("/sync/pull", headers=hdr(tok)).json()
    assert len(pulled["changes"]) == 1
    assert pulled["changes"][0]["data"]["name"] == "Ahmed"
    assert pulled["has_more"] is False


def test_push_is_idempotent(client):
    shop = register(client)
    body = {"changes": [change(id="fixed-uuid-0001")]}
    first = client.post("/sync/push", json=body, headers=hdr(shop["token"])).json()
    retry = client.post("/sync/push", json=body, headers=hdr(shop["token"])).json()
    assert first["applied"] == 1
    assert retry["applied"] == 0 and retry["ignored"] == 1
    assert retry["cursor"] == first["cursor"]


def test_last_write_wins(client):
    shop = register(client)
    h = hdr(shop["token"])
    cid = "fixed-uuid-0002"
    client.post("/sync/push", json={"changes": [change(id=cid, data={"v": "new"}, ts=2000)]}, headers=h)
    r = client.post("/sync/push", json={"changes": [change(id=cid, data={"v": "old"}, ts=1500)]}, headers=h)
    assert r.json()["ignored"] == 1
    got = client.get("/sync/pull", headers=h).json()["changes"]
    assert got[0]["data"] == {"v": "new"}


def test_delete_tombstone_syncs(client):
    shop = register(client)
    h = hdr(shop["token"])
    cid = "fixed-uuid-0003"
    client.post("/sync/push", json={"changes": [change(id=cid, ts=1000)]}, headers=h)
    cur = client.get("/sync/pull", headers=h).json()["next_cursor"]
    client.post("/sync/push", json={"changes": [change(id=cid, data=None, ts=2000, deleted=True)]}, headers=h)
    got = client.get(f"/sync/pull?since={cur}", headers=h).json()["changes"]
    assert len(got) == 1 and got[0]["deleted"] is True and got[0]["data"] is None
    # export omits tombstones
    assert client.get("/backup/export", headers=h).json()["tables"] == {}


def test_pull_pagination(client):
    shop = register(client)
    h = hdr(shop["token"])
    client.post("/sync/push", json={"changes": [change(ts=i + 1) for i in range(5)]}, headers=h)
    p1 = client.get("/sync/pull?limit=2", headers=h).json()
    assert len(p1["changes"]) == 2 and p1["has_more"] is True
    p2 = client.get(f"/sync/pull?limit=2&since={p1['next_cursor']}", headers=h).json()
    p3 = client.get(f"/sync/pull?limit=2&since={p2['next_cursor']}", headers=h).json()
    assert len(p2["changes"]) == 2 and len(p3["changes"]) == 1 and p3["has_more"] is False


def test_shops_are_isolated(client):
    a, b = register(client), register(client)
    client.post("/sync/push", json={"changes": [change()]}, headers=hdr(a["token"]))
    assert client.get("/sync/pull", headers=hdr(b["token"])).json()["changes"] == []


def test_rejects_unknown_table_and_oversize(client):
    shop = register(client)
    h = hdr(shop["token"])
    assert client.post("/sync/push", json={"changes": [change(table="users")]}, headers=h).status_code == 422
    big = change(data={"x": "a" * 70_000})
    assert client.post("/sync/push", json={"changes": [big]}, headers=h).status_code == 422


def test_accepts_ciphertext_string_payload(client):
    shop = register(client)
    h = hdr(shop["token"])
    client.post("/sync/push", json={"changes": [change(data="gAAAAAB-ciphertext==")]}, headers=h)
    got = client.get("/sync/pull", headers=h).json()["changes"]
    assert got[0]["data"] == "gAAAAAB-ciphertext=="


def test_delete_account_wipes_everything(client):
    shop = register(client)
    h = hdr(shop["token"])
    client.post("/sync/push", json={"changes": [change()]}, headers=h)
    assert client.delete("/account", headers=h).status_code == 204
    assert client.get("/sync/pull", headers=h).status_code == 401
    assert client.post("/auth/login", json={"recovery_code": shop["recovery_code"]}).status_code == 401


def test_cors_allows_capacitor_webview_origin(client):
    r = client.options(
        "/sync/push",
        headers={
            "Origin": "https://localhost",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "https://localhost"
    bad = client.options(
        "/sync/push",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in bad.headers
