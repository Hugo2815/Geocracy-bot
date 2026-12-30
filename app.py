import os
import sys
from pathlib import Path
from fastapi.responses import HTMLResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response
import uvicorn

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.main import app as base_app  # noqa: E402

CUSTOM_STYLE = """
<style id="geocracy-ui-polish">
  :root {
    --bg: #0b1020;
    --panel: rgba(17, 24, 39, 0.82);
    --border: rgba(148, 163, 184, 0.18);
    --text: #e5e7eb;
    --muted: #94a3b8;
    --accent: #38bdf8;
    --accent-2: #22c55e;
  }
  html, body {
    background: radial-gradient(circle at top left, #172554 0%, var(--bg) 55%) !important;
    color: var(--text) !important;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif !important;
  }
  .card, .panel, .box, section, main > div, table {
    backdrop-filter: blur(10px);
    border-color: var(--border) !important;
    border-radius: 14px !important;
  }
  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    overflow: hidden;
    background: var(--panel) !important;
  }
  th {
    background: rgba(30, 41, 59, 0.9) !important;
    color: #f8fafc !important;
    font-weight: 600;
    text-transform: uppercase;
    font-size: 0.75rem;
    letter-spacing: 0.06em;
  }
  td, th {
    padding: 12px 14px !important;
    border-bottom: 1px solid var(--border) !important;
  }
  tr:hover td {
    background: rgba(56, 189, 248, 0.08) !important;
  }
  button, .btn, [role="button"] {
    border-radius: 10px !important;
    transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease !important;
  }
  button:hover, .btn:hover, [role="button"]:hover {
    transform: translateY(-1px);
    box-shadow: 0 8px 24px rgba(56, 189, 248, 0.22);
    filter: brightness(1.06);
  }
  input, select, textarea {
    background: rgba(15, 23, 42, 0.85) !important;
    color: var(--text) !important;
    border: 1px solid var(--border) !important;
    border-radius: 10px !important;
  }
  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.35); border-radius: 999px; }
</style>
"""


class StyleInjectionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        content_type = response.headers.get("content-type", "")
        if "text/html" not in content_type:
            return response

        body = b"".join([chunk async for chunk in response.body_iterator])
        html = body.decode("utf-8", errors="ignore")

        if "</head>" in html and "geocracy-ui-polish" not in html:
            html = html.replace("</head>", f"{CUSTOM_STYLE}\n</head>", 1)
        elif "geocracy-ui-polish" not in html:
            html = f"{CUSTOM_STYLE}\n{html}"

        headers = dict(response.headers)
        headers.pop("content-length", None)
        return Response(
            content=html.encode("utf-8"),
            status_code=response.status_code,
            headers=headers,
            media_type="text/html",
        )


base_app.add_middleware(StyleInjectionMiddleware)


@base_app.get("/_ui-check", response_class=HTMLResponse)
async def ui_check() -> str:
    return "<h1>Geocracy UI OK</h1><p>Middleware actif sur le port 3000.</p>"


def main() -> None:
    port = int(os.getenv("PORT", "3000"))
    uvicorn.run(base_app, host="0.0.0.0", port=port)


if __name__ == "__main__":
    main()
