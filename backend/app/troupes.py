"""Troupes envoyées par le bot. Les troupes ennemies ne sont renvoyées qu'à l'administrateur."""
import hashlib
import hmac
import json
import time

from fastapi import Depends, HTTPException, Request

from .core import db, env, viewer

SCHEMA = "CREATE TABLE IF NOT EXISTS troupes(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT, updated REAL)"


def register(app):
    async def recevoir(request: Request):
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
            data = json.loads(body)
            clean = {"allies": list(data["allies"]), "ennemis": list(data["ennemis"])}
        except (ValueError, KeyError, TypeError):
            raise HTTPException(422, "Format invalide")
        with db() as con:
            con.execute(SCHEMA)
            con.execute("INSERT OR REPLACE INTO troupes VALUES(1,?,?)", (json.dumps(clean), time.time()))
        return {"allies": len(clean["allies"]), "ennemis": len(clean["ennemis"])}

    def lire(role: str = Depends(viewer)):
        with db() as con:
            con.execute(SCHEMA)
            row = con.execute("SELECT data, updated FROM troupes WHERE id=1").fetchone()
        data = json.loads(row["data"]) if row else {"allies": [], "ennemis": []}
        result = {"allies": data["allies"], "updated": row["updated"] if row else None}
        if role == "admin":
            result["ennemis"] = data["ennemis"]
        return result

    app.add_api_route("/api/sync/troupes", recevoir, methods=["POST"])
    app.router.routes.insert(0, app.router.routes.pop())
    app.add_api_route("/api/troupes", lire)
    app.router.routes.insert(0, app.router.routes.pop())
