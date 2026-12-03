import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  FileCheck2,
  FolderHeart,
  Plus,
  Users,
} from 'lucide-react';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getPredictionLabel } from '../utils/clinicalLabels';

const PIE_COLORS = ['#e11d48', '#10b981'];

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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="skeleton h-80 rounded-2xl" />
          <div className="skeleton h-80 rounded-2xl" />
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

  const pieData = [
    { name: 'Suspicion de pneumonie', value: pneumoniaCount },
    { name: 'Aucun signe évocateur de pneumonie', value: normalCount },
  ];

  const stats = [
    {
      label: 'Examens analysés',
      value: totalAnalyses,
      sub: 'Examens traités',
      icon: Activity,
      cardClass: 'stat-card-brand',
      iconBg: 'bg-brand-50 text-brand-600',
    },
    {
      label: 'Suspicion de pneumonie',
      value: pneumoniaCount,
      sub: totalAnalyses > 0 ? `${Math.round((pneumoniaCount / totalAnalyses) * 100)}% des cas` : '0% des cas',
      icon: AlertTriangle,
      cardClass: 'stat-card-rose',
      iconBg: 'bg-rose-50 text-rose-600',
      valueColor: 'text-rose-600',
    },
    {
      label: 'Sans signe évocateur',
      value: normalCount,
      sub: totalAnalyses > 0 ? `${Math.round((normalCount / totalAnalyses) * 100)}% des cas` : '0% des cas',
      icon: CheckCircle2,
      cardClass: 'stat-card-emerald',
      iconBg: 'bg-emerald-50 text-emerald-600',
      valueColor: 'text-emerald-600',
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
      label: 'Examens',
      value: summary?.totalExams ?? '—',
      sub: 'Radios archivées',
      icon: FolderHeart,
      cardClass: 'stat-card-amber',
      iconBg: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Clinical Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-sidebar-gradient p-6 sm:p-8 text-white shadow-card-hover">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-medical-500/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-40 w-40 rounded-full bg-brand-400/20 blur-2xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Bonjour, {user?.fullName || user?.username}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Retrouvez les dossiers de vos patients et consultez les examens récents.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/patients"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-medical-500 to-medical-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-medical-900/30 hover:from-medical-400 hover:to-medical-500 transition-all"
            >
              <Plus className="h-4 w-4" />
              Nouveau patient
            </Link>
          </div>
        </div>
      </div>

      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={`stat-card ${s.cardClass}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {s.label}
                  </div>
                  <div className={`mt-2 text-2xl font-extrabold tracking-tight ${s.valueColor || 'text-slate-900'}`}>
                    {s.value}
                  </div>
                </div>
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${s.iconBg}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2.5 text-[11px] font-medium text-slate-400">{s.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6">
        <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Vue d’ensemble des résultats</h2>
              <p className="text-xs text-slate-500">Examens avec ou sans signe évocateur de pneumonie</p>
            </div>
            <span className="badge bg-slate-100 text-slate-700">{totalAnalyses} examen{totalAnalyses === 1 ? '' : 's'}</span>
          </div>

          {totalAnalyses > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={4}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.08)',
                    }}
                  />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-slate-400 gap-2">
              <FileCheck2 className="h-8 w-8 text-slate-300" />
              <span>Aucun examen analysé pour le moment</span>
            </div>
          )}
        </div>

      </div>

      {/* Recent Results Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Examens récents</h2>
            <p className="text-xs text-slate-500">Consultez les derniers résultats et comptes-rendus</p>
          </div>
          <Link to="/results" className="btn-secondary py-2 px-3.5 text-xs">
            Historique complet
          </Link>
        </div>

        {summary?.recentResults?.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-header">
                <tr>
                  <th className="px-6 py-3.5">Analyse</th>
                  <th className="px-6 py-3.5">Résultat</th>
                  <th className="px-6 py-3.5 text-right">Rapport</th>
                </tr>
              </thead>
              <tbody>
                {summary.recentResults.map((r) => {
                  const isPneu = r.prediction === 'PNEUMONIA';
                  return (
                    <tr key={r.id} className="table-row">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900">Résultat #{r.id}</div>
                        <div className="text-xs text-slate-400">Examen #{r.examId}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`badge ${isPneu ? 'badge-pneumonia' : 'badge-normal'}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${isPneu ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                          {getPredictionLabel(r.prediction)}
                        </span>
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
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <Brain className="h-6 w-6" />
            </div>
            <div className="text-sm font-semibold text-slate-900">Aucun examen analysé</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Créez un dossier patient pour enregistrer son premier examen.
            </p>
            <Link to="/patients" className="btn-primary text-xs py-2 px-4 mt-2">
              <Plus className="h-4 w-4" /> Démarrer avec un patient
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
