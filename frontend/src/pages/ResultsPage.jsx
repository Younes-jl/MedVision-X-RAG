import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileBarChart2,
  Search,
  Send,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { ConfidenceBar, PredictionBadge, ValidationBadge } from '../components/ui/StatusBadge';

function formatDate(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function ResultsPage() {
  const [results, setResults] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get('/api/results')
      .then((res) => setResults(res.data || []))
      .catch((err) => setError(getApiErrorMessage(err, 'Erreur lors du chargement des résultats')))
      .finally(() => setLoading(false));
  }, []);

  const filtered = results.filter((r) => {
    const matchesClass = filter === 'ALL' || r.prediction === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      String(r.id).includes(q) ||
      String(r.patientId).includes(q) ||
      String(r.examId).includes(q) ||
      (r.modelName && r.modelName.toLowerCase().includes(q));
    return matchesClass && matchesSearch;
  });

  const pneumoniaCount = results.filter((r) => r.prediction === 'PNEUMONIA').length;
  const normalCount = results.filter((r) => r.prediction === 'NORMAL').length;
  const publishedCount = results.filter((r) => r.validationStatus === 'PUBLISHED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Historique des examens"
        subtitle="Retrouvez les résultats IA, scores de confiance et statuts de validation médicale."
        actions={
          <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-sm">
            {[
              { key: 'ALL', label: 'Tous' },
              { key: 'PNEUMONIA', label: 'Pneumonie' },
              { key: 'NORMAL', label: 'Normal' },
            ].map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  filter === key
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {/* Mini KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total résultats"
          value={results.length}
          sub="Examens enregistrés"
          icon={Activity}
          cardClass="stat-card-brand"
          iconBg="bg-brand-50 text-brand-600"
        />
        <StatCard
          label="Suspicion pneumonie"
          value={pneumoniaCount}
          sub="À confirmer cliniquement"
          icon={AlertTriangle}
          cardClass="stat-card-rose"
          iconBg="bg-rose-50 text-rose-600"
          valueColor="text-rose-600"
        />
        <StatCard
          label="Sans signe évocateur"
          value={normalCount}
          sub="Radiographies normales"
          icon={CheckCircle2}
          cardClass="stat-card-emerald"
          iconBg="bg-emerald-50 text-emerald-600"
          valueColor="text-emerald-600"
        />
        <StatCard
          label="Publiés au patient"
          value={publishedCount}
          sub="Comptes-rendus partagés"
          icon={Send}
          cardClass="stat-card-medical"
          iconBg="bg-medical-50 text-medical-600"
          valueColor="text-medical-700"
        />
      </div>

      {/* Filter Toolbar */}
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par ID résultat, patient, examen ou modèle..."
            className="input-field pl-10"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {filtered.length} résultat{filtered.length > 1 ? 's' : ''} affiché{filtered.length > 1 ? 's' : ''}
        </span>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton h-14 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileBarChart2}
            title="Aucun résultat disponible"
            description="Ajustez vos filtres ou lancez une nouvelle analyse sur un dossier patient."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-header">
                <tr>
                  <th className="px-6 py-3.5">ID</th>
                  <th className="px-6 py-3.5">Patient / Examen</th>
                  <th className="px-6 py-3.5">Modèle</th>
                  <th className="px-6 py-3.5">Résultat IA</th>
                  <th className="px-6 py-3.5">Confiance</th>
                  <th className="px-6 py-3.5">Validation</th>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5 text-right">Rapport</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="table-row">
                    <td className="px-6 py-4 font-bold text-slate-900 tabular-nums">#{r.id}</td>
                    <td className="px-6 py-4 text-xs">
                      <Link to={`/patients/${r.patientId}`} className="font-semibold text-brand-600 hover:underline">
                        Patient #{r.patientId}
                      </Link>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <Link to={`/exams/${r.examId}`} className="font-medium text-slate-600 hover:underline">
                        Examen #{r.examId}
                      </Link>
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
                      {formatDate(r.createdAt)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/results/${r.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition-colors"
                      >
                        Ouvrir <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
