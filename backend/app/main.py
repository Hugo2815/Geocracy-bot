import asyncio, hashlib, hmac, json, time
from collections import deque
from pathlib import Path
from typing import Literal
from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from . import adapters
from .core import admin, audit, bridge, db, env, make_token, read_token, viewer

app = FastAPI(title="Geocracy Control Center")
failures = deque(maxlen=20)

class Login(BaseModel):
    password: str = Field(max_length=200)

class Mission(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    agent: str = Field(min_length=1, max_length=60)
    priority: Literal["basse", "normale", "haute"] = "normale"

class MissionState(BaseModel):
    status: Literal["pending", "suspended", "cancelled"]

class Decision(BaseModel):
    approve: bool

class Event(BaseModel):
    source: str = Field(max_length=60)
    level: Literal["info", "warning", "error", "critical"]
    message: str = Field(max_length=4000)

class Agent(BaseModel):
    name: str = Field(max_length=60)
    state: Literal["ok", "error", "idle"]
    detail: str = Field("", max_length=2000)

class Repair(BaseModel):
    title: str = Field(max_length=200)
    diff: str = Field(max_length=100_000)

class TestReport(BaseModel):
    passed: bool
    report: str = Field(max_length=20_000)

class MissionReport(BaseModel):
    status: Literal["running", "done", "failed"]
    result: str = Field("", max_length=20_000)

@app.get("/api/health")
def health():
    return {"ok": True}

@app.post("/api/login")
def login(data: Login):
    now = time.time()
    if len([t for t in failures if now - t < 300]) >= 10:
        raise HTTPException(429, "Trop d'essais, réessayez dans 5 minutes")
    for role, var in (("admin", "ADMIN_PASSWORD"), ("viewer", "VIEWER_PASSWORD")):
        if env(var) and hmac.compare_digest(data.password.encode(), env(var).encode()):
            return {"token": make_token(role), "role": role}
    failures.append(now)
    raise HTTPException(401, "Mot de passe incorrect")

@app.get("/api/overview", dependencies=[Depends(viewer)])
def overview():
    with db() as con:
        get = lambda sql: [dict(r) for r in con.execute(sql)]
        return {"agents": get("SELECT * FROM agents ORDER BY name"),
                "missions": get("SELECT * FROM missions ORDER BY id DESC LIMIT 100"),
                "repairs": get("SELECT * FROM repairs ORDER BY id DESC LIMIT 50"),
                "events": get("SELECT * FROM events ORDER BY id DESC LIMIT 100")}

@app.get("/api/data/{name}", dependencies=[Depends(viewer)])
def data(name: Literal["territoires", "joueurs", "alliances", "troupes"], search: str = ""):
    return adapters.rows(name, search[:100])

@app.post("/api/missions", status_code=201)
def create_mission(m: Mission, role: str = Depends(admin)):
    with db() as con:
        cur = con.execute("INSERT INTO missions(title,agent,priority,created) VALUES(?,?,?,?)",
                          (m.title, m.agent, m.priority, time.time()))
        audit(con, role, f"mission créée #{cur.lastrowid}")
        return {"id": cur.lastrowid}

@app.patch("/api/missions/{mid}")
def change_mission(mid: int, s: MissionState, role: str = Depends(admin)):
    with db() as con:
        if not con.execute("UPDATE missions SET status=? WHERE id=?", (s.status, mid)).rowcount:
            raise HTTPException(404, "Mission inconnue")
        audit(con, role, f"mission #{mid} -> {s.status}")
    return {"ok": True}

@app.post("/api/repairs/{rid}/decision")
def decide(rid: int, d: Decision, role: str = Depends(admin)):
    status = "approved" if d.approve else "rejected"
    allowed = "('tested')" if d.approve else "('proposed','tested','failed')"
    with db() as con:
        if not con.execute(f"UPDATE repairs SET status=?, decided_by=? WHERE id=? AND status IN {allowed}",
                           (status, role, rid)).rowcount:
            raise HTTPException(409, "Transition refusée : tests réussis requis ou décision déjà prise")
        audit(con, role, f"correctif #{rid} {status}")
    return {"status": status}

# --- Territoires : même protocole signé que sync_dashboard.py du bot ---
@app.post("/api/sync/territoires")
async def sync(request: Request):
    secret, ts = env("SYNC_SECRET"), request.headers.get("x-time", "")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > 5_000_000:
            raise HTTPException(413, "Envoi trop volumineux")
    expected = hmac.new(secret.encode(), ts.encode() + b"." + body, hashlib.sha256).hexdigest()
    try:
        fresh = abs(time.time() - float(ts)) < 300
    except ValueError:
        fresh = False
    if not secret or not fresh or not hmac.compare_digest(request.headers.get("x-sig", "").encode(), expected.encode()):
        raise HTTPException(401, "Signature refusée")
    try:
        rows = json.loads(body)["rows"]
        assert isinstance(rows, list) and all(isinstance(r, dict) for r in rows)
    except (ValueError, KeyError, TypeError, AssertionError):
        raise HTTPException(422, "Format invalide")
    with db() as con:
        con.execute("INSERT OR REPLACE INTO snapshot VALUES(1,?,?)", (json.dumps(rows), time.time()))
    return {"received": len(rows)}

@app.get("/api/territoires", dependencies=[Depends(viewer)])
def territoires():
    with db() as con:
        row = con.execute("SELECT rows, updated FROM snapshot WHERE id=1").fetchone()
    return {"rows": json.loads(row["rows"]), "updated": row["updated"]} if row else {"rows": [], "updated": None}

# --- Pont avec le bot (le bot appelle le site, jamais l'inverse) ---
B = [Depends(bridge)]

@app.post("/api/bridge/events", dependencies=B, status_code=201)
def add_event(e: Event):
    with db() as con:
        con.execute("INSERT INTO events(source,level,message,created) VALUES(?,?,?,?)",
                    (e.source, e.level, e.message, time.time()))
    return {"ok": True}

@app.put("/api/bridge/agents", dependencies=B)
def upsert_agent(a: Agent):
    with db() as con:
        con.execute("INSERT OR REPLACE INTO agents VALUES(?,?,?,?)", (a.name, a.state, a.detail, time.time()))
    return {"ok": True}

@app.get("/api/bridge/missions/{agent}", dependencies=B)
def pending(agent: str):
    with db() as con:
        return [dict(r) for r in con.execute("SELECT * FROM missions WHERE agent=? AND status='pending'", (agent,))]

@app.post("/api/bridge/missions/{mid}", dependencies=B)
def report(mid: int, r: MissionReport):
    with db() as con:
        if not con.execute("UPDATE missions SET status=?, result=? WHERE id=? AND status IN ('pending','running')",
                           (r.status, r.result, mid)).rowcount:
            raise HTTPException(409, "Mission absente, suspendue, annulée ou terminée")
    return {"ok": True}

@app.post("/api/bridge/repairs", dependencies=B, status_code=201)
def propose(r: Repair):
    with db() as con:
        cur = con.execute("INSERT INTO repairs(title,diff,created) VALUES(?,?,?)", (r.title, r.diff, time.time()))
        return {"id": cur.lastrowid}

@app.post("/api/bridge/repairs/{rid}/tests", dependencies=B)
def tested(rid: int, t: TestReport):
    with db() as con:
        if not con.execute("UPDATE repairs SET tests=?, status=? WHERE id=? AND status='proposed'",
                           (t.report, "tested" if t.passed else "failed", rid)).rowcount:
            raise HTTPException(409, "Correctif non testable")
    return {"ok": True}

@app.websocket("/ws")
async def live(ws: WebSocket):
    await ws.accept()
    try:
        read_token(await asyncio.wait_for(ws.receive_text(), 10))
        last = 0
        while True:
            with db() as con:
                newest = con.execute("SELECT COALESCE(MAX(id),0) FROM events").fetchone()[0]
            if newest != last:
                last = newest
                await ws.send_json({"last_event": last})
            await asyncio.sleep(2)
    except (HTTPException, asyncio.TimeoutError):
        await ws.close(code=1008)
    except (WebSocketDisconnect, RuntimeError):
        pass

dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))
