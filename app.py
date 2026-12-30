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

from fastapi.responses import JSONResponse

from backend.app.main import app


@app.exception_handler(Exception)
async def erreur(request, exc):
    return JSONResponse({"detail": f"Erreur serveur ({type(exc).__name__}), voir les logs ACLClouds"}, status_code=500)


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("SERVER_PORT") or os.getenv("PORT") or "3000")
    uvicorn.run(app, host="0.0.0.0", port=port)
