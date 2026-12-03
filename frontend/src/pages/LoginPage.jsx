import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, HeartPulse, Lock, ShieldCheck, Sparkles, User } from 'lucide-react';
import { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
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
        message: 'Votre espace est prêt.',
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
    <main className="min-h-screen bg-[#f7f9fb] lg:grid lg:grid-cols-2">
      <section className="relative hidden min-h-screen overflow-hidden bg-[linear-gradient(145deg,#102b3f_0%,#104754_55%,#176e73_100%)] px-12 py-10 text-white lg:flex lg:flex-col xl:px-16">
        <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 right-0 h-[32rem] w-[32rem] rounded-full bg-teal-300/10 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:28px_28px]" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-300/20 ring-1 ring-inset ring-teal-100/30">
            <HeartPulse className="h-6 w-6 text-teal-100" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">MedVision X-RAG</p>
            <p className="text-xs font-medium text-teal-100/75">Votre espace de santé</p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-xl py-16">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-teal-50">
            <Sparkles className="h-3.5 w-3.5 text-teal-200" />
            Un suivi médical plus clair
          </div>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">
            Vos examens,
            <span className="mt-1 block text-teal-200">en toute simplicité.</span>
          </h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-slate-200/90">
            Retrouvez les examens thoraciques et les comptes-rendus médicaux dans un espace conçu pour vous accompagner.
          </p>

          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-teal-300/15 text-teal-100">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-semibold">Pour les médecins</h2>
              <p className="mt-1.5 text-xs leading-5 text-slate-200/75">
                Suivez les dossiers de vos patients et consultez leurs examens.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur-sm">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-300/15 text-cyan-100">
                <User className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-semibold">Pour les patients</h2>
              <p className="mt-1.5 text-xs leading-5 text-slate-200/75">
                Accédez facilement aux comptes-rendus partagés par votre médecin.
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 border-t border-white/15 pt-5 text-xs leading-5 text-slate-300/75">
          Les informations de cette plateforme ne remplacent pas l’avis d’un professionnel de santé.
        </p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8 lg:px-12">
        <div className="w-full max-w-md animate-slide-up">
          <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-md">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight text-slate-900">MedVision X-RAG</p>
              <p className="text-xs text-slate-500">Votre espace de santé</p>
            </div>
          </div>

          <div className="rounded-[1.75rem] border border-slate-200/80 bg-white p-7 shadow-[0_20px_60px_-24px_rgba(15,45,65,0.22)] sm:p-10">
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-100">
                <HeartPulse className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">Bienvenue</h2>
              <p className="mt-2 text-sm text-slate-500">
                Connectez-vous pour accéder à votre espace santé.
              </p>
            </div>

            {error && (
              <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 animate-fade-in">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="username" className="mb-2 block text-sm font-semibold text-slate-700">
                  Identifiant
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="input-field rounded-xl border-slate-200 bg-slate-50/70 py-3 pl-10 focus:bg-white"
                    placeholder="Votre identifiant"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field rounded-xl border-slate-200 bg-slate-50/70 py-3 pl-10 pr-11 focus:bg-white"
                    placeholder="Saisissez votre mot de passe"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:text-slate-600"
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-teal-600/20 transition-all hover:from-teal-600 hover:to-cyan-700 hover:shadow-teal-600/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Connexion en cours...' : 'Se connecter'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-7 border-t border-slate-100 pt-5 text-center text-xs leading-5 text-slate-500">
              Accès réservé aux comptes MedVision X-RAG.
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
