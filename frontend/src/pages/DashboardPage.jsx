import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { apiClient, getApiErrorMessage } from '../api/client';

const COLORS = ['#ef4444', '#10b981'];

export function DashboardPage() {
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
    return <div className="text-sm text-slate-500">Chargement des indicateurs...</div>;
  }

  if (error) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  const chartData = [
    { name: 'Pneumonie', value: summary?.pneumoniaCount || 0 },
    { name: 'Normal', value: summary?.normalCount || 0 },
  ];

  const stats = [
    { label: 'Analyses totales', value: summary?.totalAnalyses ?? 0 },
    { label: 'Cas Pneumonie', value: summary?.pneumoniaCount ?? 0, accent: 'text-red-600' },
    { label: 'Cas Normaux', value: summary?.normalCount ?? 0, accent: 'text-emerald-600' },
    {
      label: 'Confiance moyenne',
      value: `${((summary?.averageConfidence || 0) * 100).toFixed(1)} %`,
    },
    { label: 'Patients enregistrés', value: summary?.totalPatients ?? '—' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tableau de bord</h1>
          <p className="text-sm text-slate-500">Suivi en temps réel des analyses thoraciques IA</p>
        </div>
        <Link
          to="/patients"
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors"
        >
          Gérer les patients
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-white p-5 border border-slate-200 shadow-sm">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{s.label}</div>
            <div className={`mt-2 text-2xl font-bold ${s.accent || 'text-slate-900'}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Répartition des prédictions</h2>
          {summary?.totalAnalyses > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={4}>
                    {chartData.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              Aucune analyse effectuée pour le moment
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-xl bg-white p-6 border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Analyses récentes</h2>
          {summary?.recentResults?.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Résultat</th>
                    <th className="py-2 pr-4">Prédiction</th>
                    <th className="py-2 pr-4">Confiance</th>
                    <th className="py-2 pr-4">Modèle</th>
                    <th className="py-2 text-right">Détails</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.recentResults.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-medium text-slate-900">#{r.id} (Exam #{r.examId})</td>
                      <td className="py-2.5 pr-4">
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
                      <td className="py-2.5 pr-4">{(r.confidence * 100).toFixed(1)} %</td>
                      <td className="py-2.5 pr-4 text-slate-600">{r.modelName}</td>
                      <td className="py-2.5 text-right">
                        <Link to={`/results/${r.id}`} className="text-sky-600 hover:underline font-medium">
                          Ouvrir
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-400">
              Créez un patient, ajoutez un examen et lancez une analyse IA pour voir l'historique ici.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
