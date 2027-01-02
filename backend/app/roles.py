"""Deux accès : joueur (VIEWER_PASSWORD) et administrateur (ADMIN_PASSWORD)."""
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse

from .core import read_token

# Seules ces routes sont ouvertes à un joueur. Tout le reste de /api lui est refusé.
# /api/troupes filtre elle-même : un joueur ne reçoit jamais les troupes ennemies.
OUVERTES = {"/api/health", "/api/login", "/api/territoires", "/api/troupes"}


def register(app):
    @app.middleware("http")
    async def filtrer(request: Request, call_next):
        path = request.url.path
        libre = not path.startswith("/api/") or path in OUVERTES
        # Le bot s'authentifie avec ses propres secrets.
        bot = path.startswith(("/api/sync/", "/api/bridge/"))
        token = request.headers.get("authorization", "").removeprefix("Bearer ")
        if libre or bot or not token:
            return await call_next(request)
        try:
            role = read_token(token)
        except (HTTPException, ValueError, KeyError):
            return await call_next(request)  # la route renverra elle-même l'erreur
        if role == "admin":
            return await call_next(request)
        if path == "/api/overview":
            return JSONResponse({"agents": [], "missions": [], "repairs": [], "events": []})
        return JSONResponse({"detail": "Réservé à l'administrateur"}, status_code=403)
