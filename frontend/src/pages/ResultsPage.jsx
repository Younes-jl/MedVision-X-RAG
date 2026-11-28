import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';

export function ResultsPage() {
  const [results, setResults] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get('/api/results')
      .then((res) => setResults(res.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Erreur lors du chargement des résultats')))
      .finally(() => setLoading(false));
  }, []);

  const filtered = results.filter((r) => filter === 'ALL' || r.prediction === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Historique des analyses IA</h1>
          <p className="text-sm text-slate-500">Liste complète des inférences CNN / ResNet18 / ViT</p>
        </div>
        <div className="flex gap-2">
          {['ALL', 'PNEUMONIA', 'NORMAL'].map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                filter === key
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {key === 'ALL' ? 'Tous' : key}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Chargement...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">Aucun résultat disponible.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Patient / Examen</th>
                <th className="px-4 py-3">Prédiction</th>
                <th className="px-4 py-3">Confiance</th>
                <th className="px-4 py-3">Modèle</th>
                <th className="px-4 py-3">Latence</th>
                <th className="px-4 py-3 text-right">Détail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium">#{r.id}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <Link to={`/patients/${r.patientId}`} className="text-sky-600 hover:underline">
                      Patient #{r.patientId}
                    </Link>
                    {' · '}
                    <Link to={`/exams/${r.examId}`} className="hover:underline">
                      Exam #{r.examId}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        r.prediction === 'PNEUMONIA'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {r.prediction}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium">{(r.confidence * 100).toFixed(2)} %</td>
                  <td className="px-4 py-3 text-slate-600">
                    {r.modelName} ({r.modelVersion})
                  </td>
                  <td className="px-4 py-3 text-slate-500">{r.processingTimeMs} ms</td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/results/${r.id}`} className="text-sky-600 hover:underline font-medium">
                      Ouvrir
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
