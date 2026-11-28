# MedVision AI (MedVision-X-RAG)

> **Avertissement :** Prototype académique de recherche pour la détection de pneumonie sur radiographies thoraciques. **Ne constitue en aucun cas un outil de diagnostic médical.**

## État d'avancement du dépôt

| Composant | Dossier | Statut |
|---|---|---|
| Expérimentations & entraînement IA | `ai/` | ✅ Notebook Colab + CNN 1-classe + XGBoost ; scripts 2-classes & split patient ajoutés |
| Microservice d'inférence FastAPI | `ai-service/` | ✅ API complète (`/api/ai/predict`, `/health`, `/model-info`, `/metrics`, Grad-CAM) |
| Infrastructure dev (DBs, RabbitMQ, Mailpit) | `docker/` | ✅ `docker/docker-compose.dev.yml` prêt |
| Documentation & Architecture | `docs/` | 🔄 [ARCHITECTURE.md](docs/ARCHITECTURE.md) ajouté (diagrammes UML à finaliser) |
| Microservices Spring Boot | `backend/` | 🔄 `config-server`, `eureka-server`, `patient-service`, `auth-service`, `api-gateway` prêts & testés (V1–V2) ; `exam`/`analysis`/`notification` à venir |
| Frontend React | `frontend/` | 🔲 À créer |
| Collection Postman | `postman/` | 🔄 [medvision-v1-v2.postman_collection.json](postman/medvision-v1-v2.postman_collection.json) |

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

## Lancement infrastructure de développement (V1+)

```powershell
cd docker
docker compose -f docker-compose.dev.yml up -d
```

- RabbitMQ UI : `http://localhost:15672` (`guest` / `guest`)
- Mailpit UI : `http://localhost:8025`
- PostgreSQL : ports `5441` (`auth_db`), `5442` (`patient_db`), `5443` (`exam_db`), `5444` (`analysis_db`)

## Lancement backend Spring Boot (V1–V2)

Après avoir démarré `docker/docker-compose.dev.yml`, compiler et tester tous les microservices :

```powershell
cd backend
mvn -B clean verify
```

Ordre de démarrage local :
1. `config-server` (`:8888`)
2. `eureka-server` (`:8761`)
3. `auth-service` (`:8081`), `patient-service` (`:8082`)
4. `api-gateway` (`:8080`)

## Jeu de données

Chest X-Ray Images (Pneumonia) — données publiques et anonymisées (Kaggle).
