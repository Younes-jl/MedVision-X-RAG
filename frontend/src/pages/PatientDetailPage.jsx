import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';

export function PatientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [patient, setPatient] = useState(null);
  const [exams, setExams] = useState([]);
  const [results, setResults] = useState([]);
  const [modality, setModality] = useState('CHEST_XRAY');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [pRes, eRes, rRes] = await Promise.all([
        apiClient.get(`/api/patients/${id}`),
        apiClient.get('/api/exams', { params: { patientId: id } }),
        apiClient.get(`/api/patients/${id}/results`),
      ]);
      setPatient(pRes.data);
      setExams(eRes.data);
      setResults(rRes.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de charger la fiche patient'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [id]);

  async function handleCreateExam(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const { data } = await apiClient.post('/api/exams', {
        patientId: Number(id),
        modality,
        clinicalNotes,
      });
      navigate(`/exams/${data.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors de la création de l’examen'));
      setCreating(false);
    }
  }

  if (loading) return <div className="text-sm text-slate-500">Chargement de la fiche patient...</div>;
  if (!patient) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
        {error || 'Patient introuvable'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/patients" className="text-xs font-medium text-sky-600 hover:underline">
            ← Retour aux patients
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            {patient.firstName} {patient.lastName}
          </h1>
          <p className="text-sm text-slate-500">
            Code <span className="font-mono font-semibold">{patient.patientCode}</span> · Né(e) en {patient.birthYear} · Genre {patient.gender}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Créer un examen thoracique</h2>
          <form onSubmit={handleCreateExam} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Modalité</label>
              <input
                type="text"
                value={modality}
                onChange={(e) => setModality(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Notes cliniques</label>
              <textarea
                rows={3}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Ex : Toux persistante, fièvre..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {creating ? 'Création...' : 'Créer et importer une radio'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 mb-4">Examens ({exams.length})</h2>
            {exams.length === 0 ? (
              <p className="text-sm text-slate-400">Aucun examen pour ce patient.</p>
            ) : (
              <div className="space-y-3">
                {exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        Examen #{ex.id} · {ex.modality}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {ex.clinicalNotes || 'Sans notes'} · Statut : <span className="font-medium">{ex.status}</span>
                      </div>
                    </div>
                    <Link
                      to={`/exams/${ex.id}`}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-100"
                    >
                      Ouvrir l'examen
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 mb-4">Historique des analyses IA ({results.length})</h2>
            {results.length === 0 ? (
              <p className="text-sm text-slate-400">Aucune analyse réalisée pour ce patient.</p>
            ) : (
              <div className="space-y-2">
                {results.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          r.prediction === 'PNEUMONIA'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {r.prediction}
                      </span>
                      <span className="text-slate-700 font-medium">{(r.confidence * 100).toFixed(1)} %</span>
                      <span className="text-xs text-slate-400">Exam #{r.examId}</span>
                    </div>
                    <Link to={`/results/${r.id}`} className="text-sky-600 hover:underline font-medium">
                      Voir détail
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
