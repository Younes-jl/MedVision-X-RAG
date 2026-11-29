import {
  Activity,
  Brain,
  Cpu,
  Database,
  Lock,
  Mail,
  Network,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';

const SERVICES = [
  {
    name: 'API Gateway',
    port: '8080',
    tech: 'Spring Cloud Gateway',
    role: 'Point d’entrée unique, validation JWT HS256 & routage RBAC (/api/ai/** réservé ADMIN).',
    color: 'border-brand-200 bg-brand-50/50',
    icon: ShieldCheck,
  },
  {
    name: 'Eureka Discovery',
    port: '8761',
    tech: 'Netflix Eureka',
    role: 'Registre dynamique de découverte de services et load-balancing inter-microservices.',
    color: 'border-sky-200 bg-sky-50/50',
    icon: Network,
  },
  {
    name: 'Config Server',
    port: '8888',
    tech: 'Spring Cloud Config',
    role: 'Centralisation des profils YAML, routes Gateway et paramètres Resilience4j.',
    color: 'border-slate-200 bg-slate-50',
    icon: Server,
  },
  {
    name: 'Auth Service',
    port: '8081',
    tech: 'Spring Security + PostgreSQL',
    role: 'Authentification, génération de tokens JWT et gestion des comptes cliniques.',
    color: 'border-indigo-200 bg-indigo-50/50',
    icon: Lock,
  },
  {
    name: 'Patient Service',
    port: '8082',
    tech: 'Spring Data JPA + PostgreSQL',
    role: 'CRUD dossiers patients, recherche multi-critères et archivage logique sécurisé.',
    color: 'border-medical-200 bg-medical-50/50',
    icon: Database,
  },
  {
    name: 'Exam Service',
    port: '8083',
    tech: 'Multipart Storage + PostgreSQL',
    role: 'Stockage des clichés radiographiques PNG/JPEG et blocage 409 sur patient archivé.',
    color: 'border-emerald-200 bg-emerald-50/50',
    icon: Activity,
  },
  {
    name: 'Analysis Service',
    port: '8084',
    tech: 'OpenFeign + Resilience4j + PostgreSQL',
    role: 'Orchestration IA idempotente (Idempotency-Key), CircuitBreaker & métriques dashboard.',
    color: 'border-amber-200 bg-amber-50/50',
    icon: Zap,
  },
  {
    name: 'Notification Service',
    port: '8085',
    tech: 'RabbitMQ + JavaMail / Mailpit',
    role: 'Consommation asynchrone des événements AMQP et alertes cliniques automatiques.',
    color: 'border-rose-200 bg-rose-50/50',
    icon: Mail,
  },
  {
    name: 'AI Service (X-RAG)',
    port: '8000',
    tech: 'FastAPI + PyTorch + RAG/NLI',
    role: 'Inférence CNN/ResNet/ViT, Grad-CAM & Attention Rollout, RAG hybride & DeBERTa NLI.',
    color: 'border-brand-300 bg-gradient-to-br from-brand-50 to-medical-50',
    icon: Brain,
  },
];

const PATTERNS = [
  {
    title: 'Résilience & Dégradation Gracieuse',
    desc: 'Resilience4j CircuitBreaker isole les pannes temporaires de Patient-Service ou Exam-Service pour retourner un diagnostic partiel exploitable (warnings[]) sans crash.',
  },
  {
    title: 'Idempotence Anti-Doublon',
    desc: 'Chaque requête POST /analyze transporte un UUID Idempotency-Key garantissant l’absence de double inférence ou double facturation en cas de retry réseau.',
  },
  {
    title: 'Sécurité Défense en Profondeur',
    desc: 'En production Docker, tous les ports internes PostgreSQL/Microservices sont isolés sur le réseau privé Docker ; seul le proxy Nginx HTTPS/HTTP frontal est exposé.',
  },
];

export function ArchitecturePage() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-sidebar-gradient p-6 sm:p-8 text-white shadow-card-hover relative overflow-hidden">
        <div className="pointer-events-none absolute -right-12 -bottom-12 h-56 w-56 rounded-full bg-medical-500/20 blur-3xl" />
        <div className="relative z-10 max-w-3xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-medical-200 ring-1 ring-white/15">
            <Cpu className="h-3.5 w-3.5" /> Architecture Cloud-Native EMSI
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Topologie Microservices & Flux de Données
          </h1>
          <p className="text-sm text-slate-300">
            Vue d'ensemble des 8 microservices Spring Boot, du service d'inférence IA FastAPI, des bases
            PostgreSQL dédiées (Database-per-Service) et du bus asynchrone RabbitMQ.
          </p>
        </div>
      </div>

      {/* Microservices Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {SERVICES.map((svc) => {
          const Icon = svc.icon;
          return (
            <div
              key={svc.name}
              className={`rounded-2xl border p-5 shadow-card transition-all hover:shadow-card-hover ${svc.color}`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white shadow-sm text-brand-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">{svc.name}</h3>
                    <div className="text-[11px] font-medium text-slate-500">{svc.tech}</div>
                  </div>
                </div>
                <span className="rounded-lg bg-white/90 px-2 py-1 font-mono text-xs font-bold text-slate-700 border border-slate-200/70">
                  :{svc.port}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{svc.role}</p>
            </div>
          );
        })}
      </div>

      {/* Engineering Patterns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {PATTERNS.map((p) => (
          <div
            key={p.title}
            className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-card space-y-2"
          >
            <h3 className="text-sm font-bold text-slate-900">{p.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{p.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
