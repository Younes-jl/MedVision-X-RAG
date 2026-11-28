# Architecture Technique — MedVision AI

> **Prototype académique de recherche** — Détection assistée de la pneumonie sur radiographies thoraciques avec explicabilité (Grad-CAM), microservices Spring Cloud, service IA FastAPI et validation RAG/NLI.

## 1. Vue d'ensemble des microservices

| Service | Technologie | Port | Base / Stockage | Rôle |
|---|---|---:|---|---|
| `config-server` | Spring Cloud Config | `8888` | Classpath (`configs/*.yml`) | Configuration centralisée |
| `eureka-server` | Netflix Eureka | `8761` | En mémoire | Annuaire et découverte des services |
| `api-gateway` | Spring Cloud Gateway (WebFlux) | `8080` | — | Point d'entrée unique, CORS, validation JWT |
| `auth-service` | Spring Boot + Security + JJWT | `8081` | PostgreSQL `auth_db` (`5441`) | Utilisateurs, rôles, émission JWT (HS256 + BCrypt) |
| `patient-service` | Spring Boot + Data JPA | `8082` | PostgreSQL `patient_db` (`5442`) | Gestion CRUD & archivage des dossiers patients |
| `exam-service` | Spring Boot + OpenFeign | `8083` | PostgreSQL `exam_db` (`5443`) + volume images | Examens cliniques & upload sécurisé des radios |
| `analysis-service` | Spring Boot + OpenFeign + RabbitMQ | `8084` | PostgreSQL `analysis_db` (`5444`) | Orchestration IA, idempotence, Resilience4j, dashboard |
| `notification-service` | Spring Boot + AMQP + Mail | `8085` | — | Consommateur RabbitMQ & alertes email (Mailpit) |
| `ai-service` | FastAPI + PyTorch | `8000` | Modèles `.pt` / `model_info.json` | Inférence CNN/ResNet18/ViT, Grad-CAM, endpoints RAG |

## 2. Diagramme de flux principal

```mermaid
flowchart LR
    UI["Frontend React / Postman"] -->|"JWT Bearer"| GW["API Gateway :8080"]
    GW -->|/api/auth/**, /api/users/**| AUTH["auth-service :8081"]
    GW -->|/api/patients/**| PAT["patient-service :8082"]
    GW -->|/api/exams/**| EXAM["exam-service :8083"]
    GW -->|/api/exams/*/analyze, /api/results/**, /api/dashboard/**| ANA["analysis-service :8084"]
    GW -->|/api/ai/**| AI["ai-service :8000"]

    EXAM -->|OpenFeign verify patient| PAT
    ANA -->|OpenFeign exam & image| EXAM
    ANA -->|OpenFeign patient| PAT
    ANA -->|OpenFeign inference| AI
    ANA -->|Event AMQP| RMQ["RabbitMQ :5672"]
    RMQ -->|Consume| NOTIF["notification-service :8085"]
    NOTIF -->|SMTP| MAIL["Mailpit :1025"]
```

## 3. Sécurité & Authentification (JWT)

1. Le client s'authentifie via `POST /api/auth/login` (`auth-service`).
2. `auth-service` vérifie le mot de passe haché avec **BCrypt** et signe un JWT HS256 contenant `sub` (username), `userId`, `role` (`ADMIN`, `DOCTOR`, `RADIOLOGIST`, `TECHNICIAN`) et `fullName`.
3. `api-gateway` intercepte toutes les requêtes (sauf `/api/auth/login` et `/actuator/health`), vérifie la signature et l'expiration du JWT, contrôle le rôle `ADMIN` sur `/api/users/**`, puis propage `X-Auth-Username` et `X-Auth-Role`.
4. Aucun secret n'est codé en dur : utiliser `.env` (copié depuis `.env.example`) pour `JWT_SECRET`, les mots de passe PostgreSQL et `ADMIN_PASSWORD`.

## 4. Base de données par service (Pattern Database-per-Service)

Chaque microservice métier possède sa propre instance PostgreSQL isolée afin d'éviter le couplage fort par jointures inter-services. La communication inter-services passe exclusivement par **OpenFeign** (synchrone, découverte via **Eureka**) et **RabbitMQ** (asynchrone).

## 5. Conventions Git & Rollback

- Branche `main` protégée : tout développement se fait sur une branche `feature/...` puis est fusionné par Pull Request.
- Commits au format *Conventional Commits* (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`).
- Jalons tagués (`v0-friend-baseline`, `v0.1-ai-service`, `v1-...`) permettant un retour instantané vers n'importe quelle version stable.
