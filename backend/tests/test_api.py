import sqlite3, pytest
from fastapi.testclient import TestClient
from app.main import app
from app import adapters

@pytest.fixture
def c(tmp_path, monkeypatch):
    for k, v in {"DASHBOARD_DB": str(tmp_path / "d.db"), "SESSION_SECRET": "s" * 40, "BRIDGE_TOKEN": "b" * 40,
                 "ADMIN_PASSWORD": "test-admin", "VIEWER_PASSWORD": "test-viewer", "GEOCRACY_DB": "",
                 "DATASETS_FILE": str(tmp_path / "m.json")}.items():
        monkeypatch.setenv(k, v)
    return TestClient(app)

def auth(c, pw):
    return {"Authorization": "Bearer " + c.post("/api/login", json={"password": pw}).json()["token"]}

def test_permissions(c):
    m = {"title": "Audit", "agent": "audit"}
    assert c.get("/api/overview").status_code == 401
    assert c.post("/api/missions", json=m, headers=auth(c, "test-viewer")).status_code == 403
    assert c.post("/api/missions", json=m, headers=auth(c, "test-admin")).status_code == 201

def test_approval_requires_tests(c):
    b, a = {"X-Bridge-Token": "b" * 40}, auth(c, "test-admin")
    rid = c.post("/api/bridge/repairs", json={"title": "x", "diff": "-a\n+b"}, headers=b).json()["id"]
    url = f"/api/repairs/{rid}/decision"
    assert c.post(url, json={"approve": True}, headers=a).status_code == 409
    c.post(f"/api/bridge/repairs/{rid}/tests", json={"passed": True, "report": "ok"}, headers=b)
    assert c.post(url, json={"approve": True}, headers=a).status_code == 200

def test_adapter(c, tmp_path, monkeypatch):
    assert adapters.rows("joueurs")["configured"] is False
    p = tmp_path / "bot.db"
    con = sqlite3.connect(p); con.execute("CREATE TABLE demo(nom TEXT)"); con.execute("INSERT INTO demo VALUES('DEMO')"); con.commit(); con.close()
    (tmp_path / "m.json").write_text('{"joueurs":{"table":"demo","columns":["nom"]}}')
    monkeypatch.setenv("GEOCRACY_DB", str(p))
    assert adapters.rows("joueurs", "DEM")["rows"] == [{"nom": "DEMO"}]
    with adapters.readonly(p) as ro, pytest.raises(sqlite3.OperationalError):
        ro.execute("DELETE FROM demo")

def test_sync(c, monkeypatch):
    import hashlib, hmac, time
    monkeypatch.setenv("SYNC_SECRET", "k" * 40)
    body, ts = b'{"rows":[{"ville":"DEMO","obsolete":0}],"applied":[]}', str(time.time())
    sig = hmac.new(b"k" * 40, ts.encode() + b"." + body, hashlib.sha256).hexdigest()
    bad = {"X-Time": ts, "X-Sig": "0"}
    assert c.post("/api/sync/territoires", content=body, headers=bad).status_code == 401
    assert c.post("/api/sync/territoires", content=body, headers={"X-Time": ts, "X-Sig": sig}).status_code == 200
    assert c.get("/api/territoires", headers=auth(c, "test-viewer")).json()["rows"][0]["ville"] == "DEMO"
