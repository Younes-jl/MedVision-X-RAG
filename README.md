# MedVision AI (MedVision-X-RAG)

> **Avertissement :** Prototype académique de recherche pour la détection de pneumonie sur radiographies thoraciques. **Ne constitue en aucun cas un outil de diagnostic médical.**

## État d'avancement du dépôt

| Composant | Dossier | Statut |
|---|---|---|
| Expérimentations & entraînement IA | `ai/` | ✅ Notebook Colab + CNN 1-classe + XGBoost ; scripts 2-classes & split patient ajoutés |
| Microservice d'inférence FastAPI | `ai-service/` | ✅ API complète (`/api/ai/predict`, `/health`, `/model-info`, `/metrics`, Grad-CAM) |
| Infrastructure dev (DBs, RabbitMQ, Mailpit) | `docker/` | ✅ `docker/docker-compose.dev.yml` prêt |
| Documentation & Architecture | `docs/` | 🔄 [ARCHITECTURE.md](docs/ARCHITECTURE.md) ajouté (diagrammes UML à finaliser) |
| Microservices Spring Boot | `backend/` | ✅ 8/8 services (`config`, `eureka`, `patient`, `auth`, `gateway`, `exam`, `analysis`, `notification`) compilés & testés (V1–V6) |
| Frontend React | `frontend/` | ✅ Vite + Tailwind + Recharts ([Dockerfile](frontend/Dockerfile) + [nginx.conf](frontend/nginx.conf)) |
| Collection Postman | `postman/` | ✅ [V1–V2](postman/medvision-v1-v2.postman_collection.json) & [E2E complet](postman/medvision-full-e2e.postman_collection.json) |
| CI GitHub Actions | `.github/` | ✅ [ci.yml](.github/workflows/ci.yml) (Maven + FastAPI pytest + Frontend build) |
| Stack Docker complète | `docker-compose.yml` | ✅ 16 conteneurs orchestrés avec healthchecks ([docker-compose.yml](docker-compose.yml)) |

## Prérequis

- Java 17 (Temurin) + Maven 3.9+
- Docker Desktop (WSL 2 activé sous Windows)
- Node.js 22.x + npm
- Python 3.11+

## Lancement rapide (service IA)

```powershell
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload
```

Documentation Swagger locale : `http://localhost:8000/docs`

> Astuce dev avec l'ancien checkpoint `ai/artifacts/cnn/best_model.pth` :
> ```powershell
> $env:MODEL_NAME="legacy_cnn"
> $env:MODEL_DIR="../ai/artifacts/cnn"
> uvicorn app.main:app --port 8000
> ```

## Lancement complet via Docker Compose (16 conteneurs)

À la racine du dépôt :

```powershell
# Si la stack dev est déjà lancée, libérer d'abord les ports PostgreSQL/RabbitMQ :
docker compose -f docker/docker-compose.dev.yml down

copy .env.example .env
# Renseigner les mots de passe et JWT_SECRET dans .env si souhaité
docker compose up -d --build
```

Accès une fois la stack `healthy` :
- **Interface clinique React (Nginx)** : `http://localhost:8088` (compte initial `admin` / `admin123` ou `$ADMIN_PASSWORD`)
- **API Gateway** : `http://localhost:8080`
- **Eureka Dashboard** : `http://localhost:8761`
- **Service IA FastAPI (Swagger)** : `http://localhost:8000/docs` *(charge `best_model.pth` par défaut ou `resnet18` via `.env`)*
- **RabbitMQ Management** : `http://localhost:15672` (`guest` / `guest`)
- **Mailpit UI** : `http://localhost:8025`

## Lancement infrastructure de développement (V1+)

```powershell
cd docker
docker compose -f docker-compose.dev.yml up -d
```

- RabbitMQ UI : `http://localhost:15672` (`guest` / `guest`)
- Mailpit UI : `http://localhost:8025`
- PostgreSQL : ports `5441` (`auth_db`), `5442` (`patient_db`), `5443` (`exam_db`), `5444` (`analysis_db`)

## Lancement backend Spring Boot (V1–V6)

Après avoir démarré `docker/docker-compose.dev.yml`, compiler et tester les 8 microservices :

```powershell
cd backend
mvn -B clean verify
```

Ordre de démarrage local :
1. `config-server` (`:8888`)
2. `eureka-server` (`:8761`)
3. Services métier : `auth-service` (`:8081`), `patient-service` (`:8082`), `exam-service` (`:8083`), `analysis-service` (`:8084`), `notification-service` (`:8085`)
4. `api-gateway` (`:8080`) + `ai-service` (`:8000`)

## Jeu de données

Chest X-Ray Images (Pneumonia) — données publiques et anonymisées (Kaggle).
