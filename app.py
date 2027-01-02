"""Point d'entrée ACLClouds : python app.py"""
import os
import sqlite3
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)


def writable(path):
    try:
        con = sqlite3.connect(path, timeout=5)
        try:
            con.execute("CREATE TABLE IF NOT EXISTS _probe(x)")
            con.execute("DROP TABLE _probe")
            con.commit()
        finally:
            con.close()
        return True
    except sqlite3.Error as error:
        print(f"Base inutilisable ({path}) : {error}", flush=True)
        return False


if not writable(os.getenv("DASHBOARD_DB") or "dashboard.db"):
    os.environ["DASHBOARD_DB"] = str(Path(tempfile.gettempdir()) / "geocracy.db")
    print("ATTENTION : base temporaire, effacée à chaque redéploiement.", flush=True)

from fastapi.responses import HTMLResponse, JSONResponse

from backend.app import historique, roles, troupes
from backend.app.main import app

historique.register(app)
troupes.register(app)
roles.register(app)


@app.exception_handler(Exception)
async def erreur(request, exc):
    return JSONResponse({"detail": f"Erreur serveur ({type(exc).__name__}), voir les logs ACLClouds"}, status_code=500)


def accueil():
    html = (ROOT / "frontend" / "dist" / "index.html").read_text(encoding="utf-8")
    names = ("carte", "historique", "villes", "troupes", "roles")
    scripts = "".join(f'<script src="/{name}.js"></script>\n' for name in names)
    return HTMLResponse(html.replace("</body>", scripts + "</body>"))


# La page d'accueil doit passer avant les fichiers statiques montés sur "/".
app.add_api_route("/", accueil, include_in_schema=False)
app.router.routes.insert(0, app.router.routes.pop())


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("SERVER_PORT") or os.getenv("PORT") or "3000")
    uvicorn.run(app, host="0.0.0.0", port=port)
