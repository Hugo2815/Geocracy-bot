# Geocracy · Centre de contrôle (socle v0.1)

## Contenu
- `backend/` API FastAPI, rôles admin/lecture, journal d'audit, WebSocket
- `frontend/` React + TypeScript
- `bridge/client.py` pont à brancher dans le bot
- `config/datasets.json` adaptateurs des bases (lecture seule)

Documentation de l'API : `/docs` une fois le serveur lancé. Santé : `/api/health`.
Le schéma propre au site est créé automatiquement (`backend/app/core.py`).

## Installation
    cp .env.example .env   # remplir ; secrets : python -c "import secrets;print(secrets.token_hex(32))"
    set -a; . ./.env; set +a
    pip install -r backend/requirements.txt
    (cd frontend && npm ci && npm run build)
    uvicorn app.main:app --app-dir backend --port 8000
Tests : `cd backend && python -m pytest`

## Brancher les données
    cd backend && python -m app.inspect_db /chemin/geocracy.db
Reporter les vraies tables et colonnes dans `config/datasets.json` (modèle : `datasets.example.json`).
Clés possibles : territoires, joueurs, alliances, troupes. Le site doit pouvoir lire le fichier `.db` :
deux hébergements ACLCloud séparés ne partagent pas leurs fichiers, il faut donc y déposer une copie.

## ACLCloud (à vérifier selon l'offre)
Utiliser un hébergement séparé du bot, sans remplacer le site existant. Construire `frontend/dist`
en local et l'envoyer avec le code (ou utiliser le Dockerfile si Docker est proposé).
Commande : `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $SERVER_PORT`.
Définir les variables de `.env.example`, utiliser HTTPS, sauvegarder `dashboard.db`.

## Pas encore fait
Carte interactive, import de captures par IA, écriture dans les bases du bot, sauvegarde/restauration,
déploiement et retour arrière, redémarrage du bot, explorateur de fichiers, métriques CPU/RAM/Discord,
suivi des fournisseurs IA, mémoire des agents, Tailwind.
Un correctif « approuvé » n'est PAS appliqué automatiquement.
