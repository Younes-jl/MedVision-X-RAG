import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Calendar,
  FilePlus2,
  Stethoscope,
  Upload,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

const MODALITIES = ['CHEST_XRAY', 'THORAX_PA', 'THORAX_LATERAL'];

export function PatientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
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
      showToast({
        title: `Examen #${data.id} créé`,
        message: 'Importez maintenant la radiographie thoracique.',
        variant: 'success',
      });
      navigate(`/exams/${data.id}`);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Erreur lors de la création de l’examen');
      setError(msg);
      showToast({ title: 'Création impossible', message: msg, variant: 'error' });
      setCreating(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-28 rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="skeleton h-72 rounded-2xl" />
          <div className="lg:col-span-2 skeleton h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-700">
        {error || 'Patient introuvable'}
      </div>
    );
  }

  const initials = `${(patient.firstName?.[0] || '').toUpperCase()}${(patient.lastName?.[0] || '').toUpperCase()}`;

  return (
    <div className="space-y-6">
      {/* Patient Profile Banner */}
      <div className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-medical-500 text-lg font-bold text-white shadow-md">
            {initials}
          </div>
          <div>
            <Link
              to="/patients"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 mb-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Retour aux patients
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {patient.firstName} {patient.lastName}
              </h1>
              <span className={`badge ${patient.archived ? 'badge-archived' : 'badge-active'}`}>
                {patient.archived ? 'Archivé' : 'Dossier Actif'}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                {patient.patientCode}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> Né(e) en {patient.birthYear}
              </span>
              <span>Genre : {patient.gender}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-center">
          <div className="rounded-2xl bg-slate-50 px-4 py-2.5 border border-slate-200/70">
            <div className="text-lg font-extrabold text-slate-900">{exams.length}</div>
            <div className="text-[11px] font-semibold uppercase text-slate-500">Examens</div>
          </div>
          <div className="rounded-2xl bg-brand-50/70 px-4 py-2.5 border border-brand-200/60">
            <div className="text-lg font-extrabold text-brand-700">{results.length}</div>
            <div className="text-[11px] font-semibold uppercase text-brand-600">Analyses IA</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Exam Form */}
        <div className="lg:col-span-4 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card h-fit">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Nouvel examen</h2>
              <p className="text-xs text-slate-500">Initier une radiographie thoracique</p>
            </div>
          </div>

          <form onSubmit={handleCreateExam} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Modalité
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {MODALITIES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModality(m)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                      modality === m
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={modality}
                onChange={(e) => setModality(e.target.value)}
                className="input-field font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Symptômes & Notes cliniques
              </label>
              <textarea
                rows={3}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Ex : Toux fébrile depuis 5 jours, foyer auscultatoire droit..."
                className="input-field"
              />
            </div>

            <button
              type="submit"
              disabled={creating || patient.archived}
              className="btn-medical w-full"
            >
              <Upload className="h-4 w-4" />
              {patient.archived
                ? 'Patient archivé (lecture seule)'
                : creating
                ? 'Création en cours...'
                : 'Créer & importer la radio'}
            </button>
          </form>
        </div>

        {/* Exams & AI History */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Stethoscope className="h-5 w-5 text-brand-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Examens radiologiques ({exams.length})
                </h2>
              </div>
            </div>

            {exams.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
                Aucun examen enregistré pour ce patient.
              </div>
            ) : (
              <div className="space-y-3">
                {exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 hover:bg-brand-50/30 transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-slate-900">Examen #{ex.id}</span>
                        <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-semibold text-brand-700 border border-brand-200/60">
                          {ex.modality}
                        </span>
                        <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {ex.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {ex.clinicalNotes || 'Aucune note clinique saisie'}
                      </p>
                    </div>
                    <Link
                      to={`/exams/${ex.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-brand-700 border border-brand-200 shadow-sm hover:bg-brand-50 transition-colors"
                    >
                      Ouvrir l'examen <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
            <div className="flex items-center gap-2.5 mb-4">
              <Activity className="h-5 w-5 text-medical-600" />
              <h2 className="text-base font-bold text-slate-900">
                Historique des analyses IA ({results.length})
              </h2>
            </div>

            {results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
                Aucune inférence IA effectuée pour ce patient.
              </div>
            ) : (
              <div className="space-y-2.5">
                {results.map((r) => {
                  const isPneu = r.prediction === 'PNEUMONIA';
                  return (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3 text-sm hover:border-brand-200 transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className={`badge ${isPneu ? 'badge-pneumonia' : 'badge-normal'}`}>
                          {r.prediction}
                        </span>
                        <span className="font-bold text-slate-800">
                          {(r.confidence * 100).toFixed(1)} %
                        </span>
                        <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {r.modelName}
                        </span>
                        <span className="text-xs text-slate-400">Exam #{r.examId}</span>
                      </div>
                      <Link
                        to={`/results/${r.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
                      >
                        Voir rapport XAI <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
