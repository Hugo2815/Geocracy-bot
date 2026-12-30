FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build
FROM python:3.12-slim
WORKDIR /srv
COPY backend/requirements.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY config config
COPY --from=web /web/dist frontend/dist
ENV DATASETS_FILE=/srv/config/datasets.json DASHBOARD_DB=/srv/data/dashboard.db
RUN mkdir data
CMD ["sh","-c","uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${SERVER_PORT:-8000}"]
