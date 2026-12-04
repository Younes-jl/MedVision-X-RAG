import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  FileBarChart2,
  FolderHeart,
  Gauge,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { PredictionDistributionChart } from '../components/dashboard/PredictionDistributionChart';
import { RecentConfidenceChart } from '../components/dashboard/RecentConfidenceChart';
import { ValidationPipelineCard } from '../components/dashboard/ValidationPipelineCard';
import { EmptyState } from '../components/ui/EmptyState';
import { StatCard } from '../components/ui/StatCard';
import { ConfidenceBar, PredictionBadge, ValidationBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';

function formatShortDate(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/api/dashboard/summary')
      .then((res) => setSummary(res.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Impossible de charger le tableau de bord')))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-32 w-full rounded-3xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="skeleton h-80 rounded-2xl lg:col-span-5" />
          <div className="skeleton h-80 rounded-2xl lg:col-span-4" />
          <div className="skeleton h-80 rounded-2xl lg:col-span-3" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-700 flex items-center gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const totalAnalyses = summary?.totalAnalyses ?? 0;
  const pneumoniaCount = summary?.pneumoniaCount ?? 0;
  const normalCount = summary?.normalCount ?? 0;
  const avgConfidencePct =
    typeof summary?.averageConfidence === 'number' && totalAnalyses > 0
      ? Math.round(summary.averageConfidence * 100)
      : 0;
  const pneuPct = totalAnalyses > 0 ? Math.round((pneumoniaCount / totalAnalyses) * 100) : 0;
  const normPct = totalAnalyses > 0 ? Math.round((normalCount / totalAnalyses) * 100) : 0;
  const recentResults = summary?.recentResults || [];

  const stats = [
    {
      label: 'Examens analysés',
      value: totalAnalyses,
      sub: 'Total des analyses IA',
      icon: Activity,
      cardClass: 'stat-card-brand',
      iconBg: 'bg-brand-50 text-brand-600',
    },
    {
      label: 'Suspicions pneumonie',
      value: pneumoniaCount,
      sub: `${pneuPct}% des cas analysés`,
      icon: AlertTriangle,
      cardClass: 'stat-card-rose',
      iconBg: 'bg-rose-50 text-rose-600',
      valueColor: 'text-rose-600',
      progress: totalAnalyses > 0 ? pneuPct : null,
      progressColor: 'bg-rose-500',
    },
    {
      label: 'Sans signe évocateur',
      value: normalCount,
      sub: `${normPct}% des cas analysés`,
      icon: CheckCircle2,
      cardClass: 'stat-card-emerald',
      iconBg: 'bg-emerald-50 text-emerald-600',
      valueColor: 'text-emerald-600',
      progress: totalAnalyses > 0 ? normPct : null,
      progressColor: 'bg-emerald-500',
    },
    {
      label: 'Confiance moyenne',
      value: totalAnalyses > 0 ? `${avgConfidencePct}%` : '—',
      sub: 'Score moyen du modèle',
      icon: Gauge,
      cardClass: 'stat-card-medical',
      iconBg: 'bg-medical-50 text-medical-600',
      valueColor: 'text-medical-700',
      progress: totalAnalyses > 0 ? avgConfidencePct : null,
      progressColor: 'bg-medical-500',
    },
    {
      label: 'Patients',
      value: summary?.totalPatients ?? '—',
      sub: 'Dossiers enregistrés',
      icon: Users,
      cardClass: 'stat-card-sky',
      iconBg: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Radiographies',
      value: summary?.totalExams ?? '—',
      sub: 'Examens archivés',
      icon: FolderHeart,
      cardClass: 'stat-card-amber',
      iconBg: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-hero-gradient p-6 sm:p-8 text-white shadow-card-hover">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-medical-400/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-40 w-40 rounded-full bg-brand-400/20 blur-2xl" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:24px_24px]" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-teal-100">
              <Sparkles className="h-3.5 w-3.5 text-teal-200" />
              Pilotage clinique &amp; explicabilité X-RAG
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Bonjour, {user?.fullName || user?.username}
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed">
              Supervisez les dossiers patients, les scores de confiance IA et la validation des comptes-rendus thoraciques.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/results"
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 hover:bg-white/20 transition-all"
            >
              <FileBarChart2 className="h-4 w-4" />
              Historique
            </Link>
            <Link
              to="/patients"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-medical-500 to-medical-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-black/20 hover:from-medical-400 hover:to-medical-500 transition-all"
            >
              <Plus className="h-4 w-4" />
              Nouveau patient
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {stats.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <RecentConfidenceChart results={recentResults} />
        </div>
        <div className="lg:col-span-4">
          <PredictionDistributionChart
            totalAnalyses={totalAnalyses}
            pneumoniaCount={pneumoniaCount}
            normalCount={normalCount}
          />
        </div>
        <div className="lg:col-span-3">
          <ValidationPipelineCard results={recentResults} />
        </div>
      </div>

      {/* Recent Results Table */}
      <div className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Examens récents</h2>
            <p className="text-xs text-slate-500">
              Derniers résultats générés avec modèle, confiance et statut de validation
            </p>
          </div>
          <Link to="/results" className="btn-secondary py-2 px-3.5 text-xs">
            Historique complet
          </Link>
        </div>

        {recentResults.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-header">
                <tr>
                  <th className="px-6 py-3.5">Analyse</th>
                  <th className="px-6 py-3.5">Modèle</th>
                  <th className="px-6 py-3.5">Résultat IA</th>
                  <th className="px-6 py-3.5">Confiance</th>
                  <th className="px-6 py-3.5">Validation</th>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5 text-right">Rapport</th>
                </tr>
              </thead>
              <tbody>
                {recentResults.map((r) => (
                  <tr key={r.id} className="table-row">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900 tabular-nums">Résultat #{r.id}</div>
                      <div className="text-xs text-slate-400">
                        <Link to={`/patients/${r.patientId}`} className="hover:text-brand-600 hover:underline">
                          Patient #{r.patientId}
                        </Link>
                        <span className="mx-1.5">·</span>
                        <Link to={`/exams/${r.examId}`} className="hover:text-slate-700 hover:underline">
                          Examen #{r.examId}
                        </Link>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-medium text-slate-700">
                        {r.modelName || '—'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <PredictionBadge prediction={r.prediction} />
                    </td>
                    <td className="px-6 py-4">
                      <ConfidenceBar value={r.confidence} prediction={r.prediction} />
                    </td>
                    <td className="px-6 py-4">
                      <ValidationBadge status={r.validationStatus} />
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatShortDate(r.createdAt)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/results/${r.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition-colors"
                      >
                        Consulter <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Brain}
            title="Aucun examen analysé"
            description="Créez un dossier patient pour enregistrer son premier examen et lancer l'analyse IA."
            action={
              <Link to="/patients" className="btn-primary text-xs py-2 px-4">
                <Plus className="h-4 w-4" /> Démarrer avec un patient
              </Link>
            }
          />
        )}
      </div>
    </div>
  );
}
