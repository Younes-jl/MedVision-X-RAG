# MedVision AI (MedVision-X-RAG)

> **Avertissement :** Prototype académique de recherche pour la détection de pneumonie sur radiographies thoraciques. **Ne constitue en aucun cas un outil de diagnostic médical.**

## État d'avancement du dépôt

| Composant | Dossier | Statut |
|---|---|---|
| Expérimentations & entraînement IA | `ai/` | ✅ Notebook Colab + CNN 1-classe + XGBoost ; scripts 2-classes & split patient ajoutés |
| Microservice d'inférence FastAPI | `ai-service/` | ✅ API complète (`/api/ai/predict`, `/health`, `/model-info`, `/metrics`, Grad-CAM) |
| Infrastructure dev (DBs, RabbitMQ, Mailpit) | `docker/` | ✅ `docker/docker-compose.dev.yml` prêt |
| Documentation & UML | `docs/` | 🔲 À compléter (V0) |
| Microservices Spring Boot | `backend/` | 🔲 À générer (V1 → V6) |
| Frontend React | `frontend/` | 🔲 À créer |
| Collection Postman | `postman/` | 🔲 À exporter |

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

## Jeu de données

Chest X-Ray Images (Pneumonia) — données publiques et anonymisées (Kaggle).
