import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileBarChart2, Search } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { getPredictionLabel } from '../utils/clinicalLabels';

export function ResultsPage() {
  const [results, setResults] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get('/api/results')
      .then((res) => setResults(res.data))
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
      String(r.examId).includes(q);
    return matchesClass && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Historique des examens
          </h1>
          <p className="text-sm text-slate-500">
            Retrouvez les résultats et les comptes-rendus des examens.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-sm">
          {[
            { key: 'ALL', label: 'Tous' },
            { key: 'PNEUMONIA', label: 'Suspicion de pneumonie' },
            { key: 'NORMAL', label: 'Aucun signe évocateur de pneumonie' },
          ].map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                filter === key
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par numéro de patient ou d’examen..."
            className="input-field pl-10"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500">
          {filtered.length} résultat{filtered.length > 1 ? 's' : ''} affiché{filtered.length > 1 ? 's' : ''}
        </span>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton h-14 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-2">
            <FileBarChart2 className="h-8 w-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">Aucun résultat disponible</div>
            <p className="text-xs text-slate-400">
              Ajustez vos filtres ou lancez une nouvelle analyse sur un dossier patient.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-header">
                <tr>
                  <th className="px-6 py-3.5">ID</th>
                  <th className="px-6 py-3.5">Patient / Examen</th>
                  <th className="px-6 py-3.5">Résultat</th>
                  <th className="px-6 py-3.5 text-right">Rapport</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const isPneu = r.prediction === 'PNEUMONIA';
                  return (
                    <tr key={r.id} className="table-row">
                      <td className="px-6 py-4 font-bold text-slate-900">#{r.id}</td>
                      <td className="px-6 py-4 text-xs">
                        <Link to={`/patients/${r.patientId}`} className="font-semibold text-brand-600 hover:underline">
                          Patient #{r.patientId}
                        </Link>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <Link to={`/exams/${r.examId}`} className="font-medium text-slate-600 hover:underline">
                          Exam #{r.examId}
                        </Link>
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
                          Ouvrir <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
