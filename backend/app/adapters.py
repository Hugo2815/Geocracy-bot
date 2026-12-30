"""Accès en LECTURE SEULE aux bases du bot. Aucun schéma n'est supposé."""
import json, sqlite3
from contextlib import contextmanager
from pathlib import Path
from .core import env

def config():
    path = Path(env("DATASETS_FILE", "config/datasets.json"))
    return json.loads(path.read_text()) if path.is_file() else {}

@contextmanager
def readonly(path):
    con = sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True, timeout=5)
    con.row_factory = sqlite3.Row
    try:
        yield con
    finally:
        con.close()

def q(name):
    return '"' + name.replace('"', '""') + '"'

def inspect(path):
    with readonly(path) as con:
        tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")]
        return {t: [c[1] for c in con.execute(f"PRAGMA table_info({q(t)})")] for t in tables}

def rows(name, search="", limit=200):
    spec = config().get(name)
    path = env("GEOCRACY_DB")
    if not spec or not path or not Path(path).is_file():
        return {"configured": False, "columns": [], "rows": []}
    schema = inspect(path)
    table, cols = spec["table"], spec["columns"]
    if table not in schema or not cols or not set(cols) <= set(schema[table]):
        return {"configured": False, "columns": [], "rows": [], "error": "Mapping différent du schéma réel"}
    sql = f"SELECT {','.join(map(q, cols))} FROM {q(table)}"
    args = []
    if search:
        sql += " WHERE " + " OR ".join(f"CAST({q(c)} AS TEXT) LIKE ?" for c in cols)
        args = [f"%{search}%"] * len(cols)
    with readonly(path) as con:
        found = [dict(r) for r in con.execute(sql + " LIMIT ?", [*args, limit])]
    return {"configured": True, "columns": cols, "rows": found}
