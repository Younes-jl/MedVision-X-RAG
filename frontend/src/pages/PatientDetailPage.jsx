import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Calendar,
  FilePlus2,
  HeartPulse,
  Loader2,
  MessageSquarePlus,
  Save,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getExamStatusLabel,
  getModalityLabel,
  getPredictionLabel,
  getReportStatusLabel,
} from '../utils/clinicalLabels';

const MODALITIES = [
  { value: 'CHEST_XRAY', label: 'Radiographie thoracique' },
  { value: 'THORAX_PA', label: 'Radiographie thoracique de face' },
  { value: 'THORAX_LATERAL', label: 'Radiographie thoracique de profil' },
];

export function PatientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { canCreatePatientAccount } = useAuth();
  const { showToast } = useToast();

  const [patient, setPatient] = useState(null);
  const [exams, setExams] = useState([]);
  const [results, setResults] = useState([]);
  const [notes, setNotes] = useState([]);

  const [recordForm, setRecordForm] = useState({
    bloodGroup: '',
    allergies: '',
    chronicConditions: '',
    emergencyContact: '',
  });
  const [savingRecord, setSavingRecord] = useState(false);

  const [noteForm, setNoteForm] = useState({ title: '', content: '' });
  const [addingNote, setAddingNote] = useState(false);

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountForm, setAccountForm] = useState({
    username: '',
    password: '',
    fullName: '',
    email: '',
  });
  const [creatingAccount, setCreatingAccount] = useState(false);

  const [modality, setModality] = useState('CHEST_XRAY');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [analyzingExamId, setAnalyzingExamId] = useState(null);
  const [deletingExamId, setDeletingExamId] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [pRes, eRes, rRes, mRes] = await Promise.all([
        apiClient.get(`/api/patients/${id}`),
        apiClient.get('/api/exams', { params: { patientId: id } }),
        apiClient.get(`/api/patients/${id}/results`),
        apiClient.get(`/api/patients/${id}/medical-record`),
      ]);
      const pData = pRes.data;
      setPatient(pData);
      setExams(eRes.data);
      setResults(rRes.data);

      const mData = mRes.data;
      setRecordForm({
        bloodGroup: mData?.bloodGroup || '',
        allergies: mData?.allergies || '',
        chronicConditions: mData?.chronicConditions || '',
        emergencyContact: mData?.emergencyContact || '',
      });
      setNotes(mData?.notes || []);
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

  async function handleSaveRecord(e) {
    e.preventDefault();
    setSavingRecord(true);
    try {
      const { data } = await apiClient.put(`/api/patients/${id}/medical-record`, recordForm);
      setNotes(data.notes || notes);
      showToast({
        title: 'Dossier médical mis à jour',
        message: 'Antécédents et groupe sanguin sauvegardés.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erreur de sauvegarde',
        message: getApiErrorMessage(err, 'Impossible de mettre à jour le dossier médical'),
        variant: 'error',
      });
    } finally {
      setSavingRecord(false);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    setAddingNote(true);
    try {
      const { data } = await apiClient.post(`/api/patients/${id}/notes`, noteForm);
      setNotes((prev) => [data, ...prev]);
      setNoteForm({ title: '', content: '' });
      showToast({
        title: 'Note clinique ajoutée',
        message: data.title,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erreur',
        message: getApiErrorMessage(err, 'Impossible d’ajouter la note'),
        variant: 'error',
      });
    } finally {
      setAddingNote(false);
    }
  }

  function openAccountModal() {
    if (!patient) return;
    const baseUser = `${patient.firstName}.${patient.lastName}`
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, '');
    setAccountForm({
      username: baseUser.length >= 3 ? baseUser : `patient.${patient.id}`,
      password: '',
      fullName: `${patient.firstName} ${patient.lastName}`,
      email: patient.email || '',
    });
    setShowAccountModal(true);
  }

  async function handleCreatePatientAccount(e) {
    e.preventDefault();
    setCreatingAccount(true);
    try {
      await apiClient.post('/api/users/patients', {
        ...accountForm,
        patientId: Number(id),
      });
      showToast({
        title: 'Accès Espace Patient créé',
        message: `Le compte patient est prêt et ses identifiants ont été envoyés à ${accountForm.email}.`,
        variant: 'success',
      });
      setShowAccountModal(false);
    } catch (err) {
      showToast({
        title: 'Création compte impossible',
        message: getApiErrorMessage(err, 'Erreur lors de la création de l’accès patient'),
        variant: 'error',
      });
    } finally {
      setCreatingAccount(false);
    }
  }

  async function handleDeleteExam(examId) {
    if (!window.confirm(`Supprimer définitivement l'examen #${examId} ?`)) {
      return;
    }
    setDeletingExamId(examId);
    setError('');
    try {
      await apiClient.delete(`/api/exams/${examId}`);
      setExams((prev) => prev.filter((item) => item.id !== examId));
      showToast({
        title: `Examen #${examId} supprimé`,
        message: 'L’examen a été retiré du dossier patient.',
        variant: 'success',
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Impossible de supprimer cet examen');
      setError(msg);
      showToast({ title: 'Suppression impossible', message: msg, variant: 'error' });
    } finally {
      setDeletingExamId(null);
    }
  }

  async function handleAnalyzeExam(examId) {
    setAnalyzingExamId(examId);
    setError('');
    try {
      const { data } = await apiClient.post(`/api/exams/${examId}/analyze`, null, {
        headers: { 'Idempotency-Key': `exam-${examId}` },
        timeout: 150000,
      });
      showToast({
        title: 'Analyse terminée',
        message: `Résultat : ${getPredictionLabel(data.prediction)}.`,
        variant: data.prediction === 'PNEUMONIA' ? 'warning' : 'success',
      });
      navigate(`/results/${data.id}`);
    } catch (err) {
      const isTimeout = err?.code === 'ECONNABORTED';
      const msg = isTimeout
        ? 'Le délai d’attente de l’analyse IA a été dépassé. Veuillez réessayer.'
        : getApiErrorMessage(err, 'Impossible de lancer l’analyse IA pour cet examen.');
      setError(msg);
      showToast({ title: 'Analyse impossible', message: msg, variant: 'error' });
    } finally {
      setAnalyzingExamId(null);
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
              {patient.email && <span>{patient.email}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canCreatePatientAccount && !patient.archived && (
            <button type="button" onClick={openAccountModal} className="btn-secondary text-xs">
              <UserPlus className="h-4 w-4 text-brand-600" /> Créer Accès Patient
            </button>
          )}
          <div className="rounded-2xl bg-slate-50 px-4 py-2 border border-slate-200/70 text-center">
            <div className="text-lg font-extrabold text-slate-900">{exams.length}</div>
            <div className="text-[11px] font-semibold uppercase text-slate-500">Examens</div>
          </div>
          <div className="rounded-2xl bg-brand-50/70 px-4 py-2 border border-brand-200/60 text-center">
            <div className="text-lg font-extrabold text-brand-700">{results.length}</div>
            <div className="text-[11px] font-semibold uppercase text-brand-600">Comptes-rendus</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Create Exam + Medical Record */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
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
                <select
                  value={modality}
                  onChange={(e) => setModality(e.target.value)}
                  className="input-field"
                >
                  {MODALITIES.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Symptômes & Notes cliniques
                </label>
                <textarea
                  rows={3}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  placeholder="Ex : Toux fébrile depuis 5 jours..."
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
                  ? 'Création...'
                  : 'Créer l’examen'}
              </button>
            </form>
          </div>

          {/* Medical Record Editor */}
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Dossier Médical</h2>
                <p className="text-xs text-slate-500">Terrain clinique & antécédents</p>
              </div>
            </div>

            <form onSubmit={handleSaveRecord} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Groupe sanguin</label>
                <input
                  type="text"
                  value={recordForm.bloodGroup}
                  onChange={(e) => setRecordForm({ ...recordForm, bloodGroup: e.target.value })}
                  placeholder="Ex : O+, A-"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Allergies</label>
                <textarea
                  rows={2}
                  value={recordForm.allergies}
                  onChange={(e) => setRecordForm({ ...recordForm, allergies: e.target.value })}
                  placeholder="Ex : Pénicilline, iode..."
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Antécédents & maladies chroniques
                </label>
                <textarea
                  rows={2}
                  value={recordForm.chronicConditions}
                  onChange={(e) => setRecordForm({ ...recordForm, chronicConditions: e.target.value })}
                  placeholder="Ex : Asthme, diabète type 2..."
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Contact d'urgence</label>
                <input
                  type="text"
                  value={recordForm.emergencyContact}
                  onChange={(e) => setRecordForm({ ...recordForm, emergencyContact: e.target.value })}
                  placeholder="+212 6..."
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={savingRecord} className="btn-primary w-full text-xs">
                <Save className="h-4 w-4" />
                {savingRecord ? 'Sauvegarde...' : 'Enregistrer le dossier médical'}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Exams, AI History, Clinical Notes */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
            <div className="flex items-center gap-2.5 mb-4">
              <Stethoscope className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">
                Examens radiologiques ({exams.length})
              </h2>
            </div>

            {exams.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
                Aucun examen enregistré pour ce patient.
              </div>
            ) : (
              <div className="space-y-3">
                {exams.map((ex) => {
                  const existingResult = results.find(
                    (r) => r.examId === ex.id && r.status === 'COMPLETED'
                  );
                  const isAnalyzingThis = analyzingExamId === ex.id;
                  return (
                    <div
                      key={ex.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 hover:bg-brand-50/30 transition-colors"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-bold text-slate-900">Examen #{ex.id}</span>
                          <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-semibold text-brand-700 border border-brand-200/60">
                            {getModalityLabel(ex.modality)}
                          </span>
                          <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {getExamStatusLabel(ex.status)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {ex.clinicalNotes || 'Aucune note clinique saisie'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {existingResult ? (
                          <Link
                            to={`/results/${existingResult.id}`}
                            className="btn-primary px-3.5 py-2 text-xs"
                          >
                            Voir l'analyse IA <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : ex.latestImageId ? (
                          <button
                            type="button"
                            disabled={analyzingExamId !== null}
                            onClick={() => handleAnalyzeExam(ex.id)}
                            className="btn-primary px-3.5 py-2 text-xs"
                          >
                            {isAnalyzingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {isAnalyzingThis ? 'Analyse IA...' : 'Analyser la radiographie'}
                          </button>
                        ) : null}
                        <Link
                          to={`/exams/${ex.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-brand-700 border border-brand-200 shadow-sm hover:bg-brand-50 transition-colors"
                        >
                          Ouvrir l'examen <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          disabled={deletingExamId === ex.id}
                          onClick={() => handleDeleteExam(ex.id)}
                          title={`Supprimer l'examen #${ex.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-rose-600 border border-rose-200 shadow-sm hover:bg-rose-50 disabled:opacity-50 transition-colors"
                        >
                          {deletingExamId === ex.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Supprimer
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
            <div className="flex items-center gap-2.5 mb-4">
              <Activity className="h-5 w-5 text-medical-600" />
              <h2 className="text-base font-bold text-slate-900">
                Historique des examens ({results.length})
              </h2>
            </div>

            {results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
                Aucun examen analysé pour ce patient.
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
                          {getPredictionLabel(r.prediction)}
                        </span>
                        {Number.isFinite(r.confidence) && (
                          <span className="text-xs font-semibold text-slate-700 tabular-nums">
                            {(r.confidence * 100).toFixed(1)} %
                          </span>
                        )}
                        <span className="badge badge-archived">
                          {getReportStatusLabel(r.validationStatus)}
                        </span>
                        {r.explanation && (
                          <span className="badge badge-medical">RAG</span>
                        )}
                        <span className="text-xs text-slate-400">
                          Examen #{r.examId}
                          {r.createdAt
                            ? ` · ${new Intl.DateTimeFormat('fr-FR', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              }).format(new Date(r.createdAt))}`
                            : ''}
                        </span>
                      </div>
                      <Link
                        to={`/results/${r.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
                      >
                        Consulter le compte-rendu <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Clinical Notes Timeline */}
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
            <div className="flex items-center gap-2.5">
              <MessageSquarePlus className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">
                Observations & Notes Médicales ({notes.length})
              </h2>
            </div>

            <form onSubmit={handleAddNote} className="rounded-2xl bg-slate-50 p-4 border border-slate-200/70 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={noteForm.title}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                  placeholder="Titre (ex: Suivi post-traitement)"
                  className="input-field sm:col-span-1"
                />
                <input
                  type="text"
                  required
                  value={noteForm.content}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                  placeholder="Observation clinique détaillée..."
                  className="input-field sm:col-span-2"
                />
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={addingNote} className="btn-secondary text-xs py-2">
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  {addingNote ? 'Ajout...' : 'Ajouter une note'}
                </button>
              </div>
            </form>

            {notes.length > 0 && (
              <div className="space-y-2.5">
                {notes.map((n) => (
                  <div key={n.id} className="rounded-xl border border-slate-100 bg-white p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900">{n.title}</span>
                      <span className="badge badge-doctor">{n.authorName} ({n.authorRole})</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{n.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create Patient Account Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm px-4 animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl border border-slate-200 animate-slide-up">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Créer Accès Espace Patient</h2>
                <p className="text-xs text-slate-500">
                  Lié au dossier {patient.patientCode} (Patient)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePatientAccount} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Identifiant de connexion
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={accountForm.username}
                  onChange={(e) => setAccountForm({ ...accountForm, username: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Nom complet
                </label>
                <input
                  type="text"
                  required
                  value={accountForm.fullName}
                  onChange={(e) => setAccountForm({ ...accountForm, fullName: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Email patient
                </label>
                <input
                  type="email"
                  required
                  value={accountForm.email}
                  onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
                  className="input-field"
                  placeholder="patient@exemple.fr"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Mot de passe provisoire
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={accountForm.password}
                  onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })}
                  className="input-field"
                  placeholder="Min. 6 caractères"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowAccountModal(false)} className="btn-secondary">
                  Annuler
                </button>
                <button type="submit" disabled={creatingAccount} className="btn-primary">
                  {creatingAccount ? 'Création...' : 'Activer l’Espace Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
