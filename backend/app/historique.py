"""Archive les changements de territoires à chaque envoi du bot."""
import json
import os
import tempfile
import time

from fastapi import Depends, Request

from .core import db, viewer

SCHEMA = """
CREATE TABLE IF NOT EXISTS changements(id INTEGER PRIMARY KEY, date REAL, type TEXT, ville TEXT, dept TEXT, avant TEXT, apres TEXT);
CREATE TABLE IF NOT EXISTS releves(jour TEXT, alliance TEXT, total INTEGER, PRIMARY KEY(jour, alliance));
"""


def actifs(rows):
    return {str(r.get("id")): r for r in rows if str(r.get("obsolete") or 0) in ("0", "False")}


def proprietaire(row):
    return f"{row.get('joueur') or 'inconnu'} ({row.get('alliance') or 'sans alliance'})"


def lire():
    with db() as con:
        row = con.execute("SELECT rows FROM snapshot WHERE id=1").fetchone()
    return json.loads(row["rows"]) if row else None


def archiver(avant, apres):
    nouveaux, maintenant = actifs(apres), time.time()
    changes = []
    # Le premier envoi sert de référence : il ne produit pas d'événements.
    if avant is not None:
        anciens = actifs(avant)
        for key, row in nouveaux.items():
            old = anciens.get(key)
            if old is None:
                changes.append(("nouveau", row, "", proprietaire(row)))
            elif proprietaire(old) != proprietaire(row):
                changes.append(("changement", row, proprietaire(old), proprietaire(row)))
        changes += [("retrait", row, proprietaire(row), "") for key, row in anciens.items() if key not in nouveaux]
    totaux = {}
    for row in nouveaux.values():
        alliance = str(row.get("alliance") or "").strip() or "Sans alliance"
        totaux[alliance] = totaux.get(alliance, 0) + 1
    jour = time.strftime("%Y-%m-%d")
    with db() as con:
        con.executescript(SCHEMA)
        con.executemany("INSERT INTO changements(date,type,ville,dept,avant,apres) VALUES(?,?,?,?,?,?)",
                        [(maintenant, t, str(r.get("ville") or ""), str(r.get("dept") or ""), a, b) for t, r, a, b in changes])
        con.execute("DELETE FROM releves WHERE jour=?", (jour,))
        con.executemany("INSERT INTO releves VALUES(?,?,?)", [(jour, a, n) for a, n in totaux.items()])


def register(app):
    @app.middleware("http")
    async def suivre(request: Request, call_next):
        if request.url.path != "/api/sync/territoires" or request.method != "POST":
            return await call_next(request)
        avant = lire()
        response = await call_next(request)
        if response.status_code == 200:
            try:
                archiver(avant, lire())
            except Exception as exc:  # l'historique ne doit jamais bloquer la synchronisation
                print(f"Historique non enregistré : {type(exc).__name__}: {exc}", flush=True)
        return response

    def historique():
        with db() as con:
            con.executescript(SCHEMA)
            events = [dict(r) for r in con.execute("SELECT * FROM changements ORDER BY id DESC LIMIT 200")]
            releves = [dict(r) for r in con.execute("SELECT * FROM releves ORDER BY jour")]
        temporaire = os.getenv("DASHBOARD_DB", "").startswith(tempfile.gettempdir())
        return {"changements": events, "releves": releves, "temporaire": temporaire}

    app.add_api_route("/api/historique", historique, dependencies=[Depends(viewer)])
    app.router.routes.insert(0, app.router.routes.pop())
