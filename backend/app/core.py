import base64, hashlib, hmac, json, os, sqlite3, time
from contextlib import contextmanager
from fastapi import Depends, Header, HTTPException

def env(name, default=""):
    return os.environ.get(name, default)

SCHEMA = """
CREATE TABLE IF NOT EXISTS missions(id INTEGER PRIMARY KEY, title TEXT, agent TEXT, priority TEXT,
 status TEXT DEFAULT 'pending', result TEXT DEFAULT '', created REAL);
CREATE TABLE IF NOT EXISTS repairs(id INTEGER PRIMARY KEY, title TEXT, diff TEXT, tests TEXT DEFAULT '',
 status TEXT DEFAULT 'proposed', decided_by TEXT, created REAL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, source TEXT, level TEXT, message TEXT, created REAL);
CREATE TABLE IF NOT EXISTS agents(name TEXT PRIMARY KEY, state TEXT, detail TEXT, updated REAL);
CREATE TABLE IF NOT EXISTS snapshot(id INTEGER PRIMARY KEY CHECK(id=1), rows TEXT, updated REAL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, actor TEXT, action TEXT, created REAL);
"""

@contextmanager
def db():
    con = sqlite3.connect(env("DASHBOARD_DB", "dashboard.db"), timeout=10)
    con.row_factory = sqlite3.Row
    try:
        con.executescript(SCHEMA)
        with con:
            yield con
    finally:
        con.close()

def audit(con, actor, action):
    con.execute("INSERT INTO audit(actor,action,created) VALUES(?,?,?)", (actor, action, time.time()))

def _sign(body):
    key = env("SESSION_SECRET")
    if len(key) < 32:
        raise HTTPException(503, "SESSION_SECRET non configuré (32 caractères minimum)")
    return hmac.new(key.encode(), body.encode(), hashlib.sha256).hexdigest()

def make_token(role):
    body = base64.urlsafe_b64encode(json.dumps({"role": role, "exp": time.time() + 28800}).encode()).decode()
    return f"{body}.{_sign(body)}"

def read_token(token):
    body, _, sig = token.partition(".")
    if not hmac.compare_digest(sig.encode(), _sign(body).encode()):
        raise HTTPException(401, "Session invalide")
    data = json.loads(base64.urlsafe_b64decode(body))
    if data["exp"] < time.time():
        raise HTTPException(401, "Session expirée")
    return data["role"]

def viewer(authorization: str = Header("")):
    return read_token(authorization.removeprefix("Bearer "))

def admin(role: str = Depends(viewer)):
    if role != "admin":
        raise HTTPException(403, "Réservé à l'administrateur")
    return role

def bridge(x_bridge_token: str = Header("")):
    expected = env("BRIDGE_TOKEN")
    if len(expected) < 32 or not hmac.compare_digest(x_bridge_token.encode(), expected.encode()):
        raise HTTPException(401, "Pont non autorisé")
