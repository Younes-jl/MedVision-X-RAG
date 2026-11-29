import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Brain, Eye, EyeOff, Lock, ShieldCheck, Sparkles, User } from 'lucide-react';
import { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const FEATURES = [
  {
    icon: Brain,
    title: 'Vision Deep Learning (CNN · ResNet18 · ViT)',
    desc: 'Inférence thoracique automatisée avec détection de pneumonie et évaluation multi-architectures.',
  },
  {
    icon: Activity,
    title: 'Explicabilité Visuelle (Grad-CAM & Rollout)',
    desc: 'Cartes de saillance anatomiques haute résolution et vérification de fidélité sous bruit clinique.',
  },
  {
    icon: ShieldCheck,
    title: 'RAG Médical Hybride & Vérificateur NLI',
    desc: 'Synthèse clinique ancrée sur des sources médicales [Dxx] avec contrôle anti-hallucination DeBERTa.',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedUser = await login(username, password);
      showToast({
        title: `Bienvenue, ${loggedUser.fullName || loggedUser.username}`,
        message: `Session ouverte avec le rôle ${loggedUser.role}.`,
        variant: 'success',
      });
      navigate(loggedUser.role === 'PATIENT' ? '/patient-portal' : '/', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Identifiants invalides'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Left Hero Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-1/2 xl:w-[54%] relative overflow-hidden bg-sidebar-gradient p-12 flex-col justify-between text-white">
        {/* Ambient glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-brand-500/25 blur-3xl animate-pulse-slow" />
        <div className="pointer-events-none absolute bottom-10 right-10 h-80 w-80 rounded-full bg-medical-500/20 blur-3xl animate-float" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-medical-500 shadow-lg ring-1 ring-white/25">
            <Sparkles className="h-6 w-6 text-white" />
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight">
              MedVision <span className="text-medical-300">X-RAG</span>
            </div>
            <div className="text-xs font-medium text-brand-200/80">
              Plateforme d'Imagerie Thoracique Explicable
            </div>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-xl space-y-8">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-medical-200 ring-1 ring-white/15 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Projet de Fin d'Année — EMSI 4IIR
            </span>
            <h1 className="text-4xl xl:text-[2.65rem] font-extrabold tracking-tight leading-[1.15]">
              Diagnostic assisté par{' '}
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-medical-300 via-brand-200 to-white">
                IA Explicable & RAG Clinique
              </span>
            </h1>
            <p className="text-base text-slate-300 leading-relaxed">
              Architecture microservices Spring Boot, inférence PyTorch haute précision et
              vérification sémantique anti-hallucination au service de la radiologie thoracique.
            </p>
          </div>

          <div className="space-y-4">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-start gap-4 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 backdrop-blur-sm transition-colors hover:bg-white/10"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500/40 to-medical-500/40 text-medical-200 ring-1 ring-white/15">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">{title}</h3>
                  <p className="mt-1 text-xs text-slate-300/85 leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-6">
          <span>Spring Cloud · Eureka · RabbitMQ · FastAPI · React</span>
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-slate-200 font-medium">
            v2.0 XAI-Ready
          </span>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-8 animate-slide-up">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-3 justify-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-medical-500 text-white shadow-md">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">MedVision X-RAG</h1>
              <p className="text-xs text-slate-500">Imagerie Thoracique IA</p>
            </div>
          </div>

          <div className="rounded-3xl bg-white p-8 sm:p-10 shadow-card-hover border border-slate-200/80">
            <div className="mb-7">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Connexion clinique
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Accédez au tableau de bord d'analyse radiologique sécurisé par JWT.
              </p>
            </div>

            {error && (
              <div className="mb-5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-700 animate-fade-in">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Nom d'utilisateur
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="input-field pl-10"
                    placeholder="admin ou dr.karim"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field pl-10 pr-11"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600 transition-colors"
                    aria-label={showPassword ? 'Masquer' : 'Afficher'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full py-3 text-sm"
              >
                {submitting ? 'Authentification sécurisée...' : 'Se connecter à la plateforme'}
              </button>
            </form>

            <div className="mt-7 rounded-2xl bg-slate-50 border border-slate-200/70 p-3.5 text-center text-xs text-slate-500">
              Prototype académique de recherche (EMSI) — Ne remplace pas un avis médical clinique.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
