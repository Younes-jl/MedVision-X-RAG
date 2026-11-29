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
  Gauge,
  Plus,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';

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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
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
    { name: 'Pneumonie', value: pneumoniaCount },
    { name: 'Normal', value: normalCount },
  ];

  const barData = (summary?.recentResults || [])
    .slice(0, 7)
    .reverse()
    .map((r) => ({
      name: `#${r.id}`,
      confiance: Number(((r.confidence || 0) * 100).toFixed(1)),
      latence: r.processingTimeMs || 0,
      prediction: r.prediction,
    }));

  const stats = [
    {
      label: 'Analyses IA',
      value: totalAnalyses,
      sub: 'Inférences exécutées',
      icon: Activity,
      cardClass: 'stat-card-brand',
      iconBg: 'bg-brand-50 text-brand-600',
    },
    {
      label: 'Pneumonies',
      value: pneumoniaCount,
      sub: totalAnalyses > 0 ? `${Math.round((pneumoniaCount / totalAnalyses) * 100)}% des cas` : '0% des cas',
      icon: AlertTriangle,
      cardClass: 'stat-card-rose',
      iconBg: 'bg-rose-50 text-rose-600',
      valueColor: 'text-rose-600',
    },
    {
      label: 'Clichés Normaux',
      value: normalCount,
      sub: totalAnalyses > 0 ? `${Math.round((normalCount / totalAnalyses) * 100)}% des cas` : '0% des cas',
      icon: CheckCircle2,
      cardClass: 'stat-card-emerald',
      iconBg: 'bg-emerald-50 text-emerald-600',
      valueColor: 'text-emerald-600',
    },
    {
      label: 'Confiance Moyenne',
      value: `${((summary?.averageConfidence || 0) * 100).toFixed(1)} %`,
      sub: 'Score softmax calibré',
      icon: Gauge,
      cardClass: 'stat-card-medical',
      iconBg: 'bg-medical-50 text-medical-600',
      valueColor: 'text-medical-700',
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
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-medical-200 ring-1 ring-white/15">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Système Distribué Opérationnel · Spring Cloud & FastAPI
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Bonjour, {user?.fullName || user?.username}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Supervision en temps réel des diagnostics thoraciques assistés par{' '}
              <span className="text-white font-semibold">CNN / ResNet-18 / ViT</span>, cartes{' '}
              <span className="text-medical-300 font-semibold">Grad-CAM</span> et synthèses{' '}
              <span className="text-brand-200 font-semibold">RAG médical vérifié</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/xai-rag"
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-white/20 transition-all"
            >
              <Brain className="h-4 w-4 text-medical-300" />
              Labo XAI & RAG
            </Link>
            <Link
              to="/patients"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-medical-500 to-medical-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-medical-900/30 hover:from-medical-400 hover:to-medical-500 transition-all"
            >
              <Plus className="h-4 w-4" />
              Nouveau patient / Examen
            </Link>
          </div>
        </div>
      </div>

      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Répartition diagnostique</h2>
              <p className="text-xs text-slate-500">Distribution Pneumonie vs Normal</p>
            </div>
            <span className="badge bg-slate-100 text-slate-700">{totalAnalyses} au total</span>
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
              <span>Aucune analyse effectuée pour le moment</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Indice de confiance des dernières analyses (%)
              </h2>
              <p className="text-xs text-slate-500">
                Comparatif visuel des scores de certitude du modèle actif
              </p>
            </div>
            <Link
              to="/results"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Tout voir <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {barData.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value) => [`${value} %`, 'Confiance']}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.08)',
                    }}
                  />
                  <Bar dataKey="confiance" radius={[8, 8, 0, 0]} maxBarSize={42}>
                    {barData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.prediction === 'PNEUMONIA' ? '#e11d48' : '#14b8a6'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-slate-400 gap-2">
              <Activity className="h-8 w-8 text-slate-300" />
              <span>Les scores apparaîtront après la première analyse IA</span>
            </div>
          )}
        </div>
      </div>

      {/* Recent Results Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Analyses radiologiques récentes</h2>
            <p className="text-xs text-slate-500">Accès rapide aux cartes d'activation Grad-CAM et explications RAG</p>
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
                  <th className="px-6 py-3.5">Diagnostic IA</th>
                  <th className="px-6 py-3.5">Confiance</th>
                  <th className="px-6 py-3.5">Modèle</th>
                  <th className="px-6 py-3.5">Latence</th>
                  <th className="px-6 py-3.5 text-right">Rapport</th>
                </tr>
              </thead>
              <tbody>
                {summary.recentResults.map((r) => {
                  const pct = (r.confidence * 100).toFixed(1);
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
                          {r.prediction}
                        </span>
                      </td>
                      <td className="px-6 py-4 min-w-[150px]">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isPneu ? 'bg-rose-500' : 'bg-medical-500'}`}
                              style={{ width: `${Math.min(100, Number(pct))}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-700 w-12 text-right">{pct} %</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-medium text-slate-700">
                          {r.modelName}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-slate-500">
                        {r.processingTimeMs} ms
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link
                          to={`/results/${r.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition-colors"
                        >
                          Inspecter <ArrowRight className="h-3.5 w-3.5" />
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
            <div className="text-sm font-semibold text-slate-900">Aucune analyse enregistrée</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Créez un dossier patient, importez une radiographie thoracique PNG/JPEG et lancez votre
              première inférence explicable Grad-CAM + RAG.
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
