import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AuthenticatedImage } from '../components/AuthenticatedImage';
import { useToast } from '../context/ToastContext';
import { getModalityLabel, getPredictionLabel } from '../utils/clinicalLabels';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);

export function ExamDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [exam, setExam] = useState(null);
  const [existingResult, setExistingResult] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadExam() {
    setLoading(true);
    setError('');
    try {
      const [examRes, resultsRes] = await Promise.all([
        apiClient.get(`/api/exams/${id}`),
        apiClient.get(`/api/exams/${id}/results`).catch(() => ({ data: [] })),
      ]);
      setExam(examRes.data);
      const completed = (resultsRes.data || []).find((r) => r.status === 'COMPLETED') || null;
      setExistingResult(completed);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de charger l’examen'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExam();
  }, [id]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function selectFile(file) {
    setError('');
    if (!file) {
      setSelectedFile(null);
      setPreviewUrl('');
      return;
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Format non supporté : utilisez une image PNG ou JPEG.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Le fichier dépasse la taille maximale autorisée (10 Mo).');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleFileChange(e) {
    selectFile(e.target.files?.[0]);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) selectFile(file);
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    setError('');
    const formData = new FormData();
    formData.append('file', selectedFile);
    try {
      await apiClient.post(`/api/exams/${id}/images`, formData);
      setSelectedFile(null);
      setPreviewUrl('');
      setIdempotencyKey(crypto.randomUUID());
      showToast({
        title: 'Radiographie importée',
        message: 'La radiographie a été ajoutée à l’examen.',
        variant: 'success',
      });
      await loadExam();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Erreur lors de l’envoi de la radiographie');
      setError(msg);
      showToast({ title: 'Échec de l’import', message: msg, variant: 'error' });
    } finally {
      setUploading(false);
    }
  }

  async function handleAnalyze() {
    if (existingResult) {
      navigate(`/results/${existingResult.id}`);
      return;
    }
    setAnalyzing(true);
    setError('');
    try {
      const { data } = await apiClient.post(`/api/exams/${id}/analyze`, null, {
        headers: { 'Idempotency-Key': idempotencyKey },
        timeout: 150000,
      });
      const resultLabel = getPredictionLabel(data.prediction);
      showToast({
        title: 'Analyse terminée',
        message: `Résultat : ${resultLabel}.`,
        variant: data.prediction === 'PNEUMONIA' ? 'warning' : 'success',
      });
      navigate(`/results/${data.id}`);
    } catch (err) {
      const isTimeout = err?.code === 'ECONNABORTED';
      const msg = isTimeout
        ? 'Le délai d’attente de l’analyse IA (modèle + explication RAG) a été dépassé. Veuillez réessayer.'
        : getApiErrorMessage(err, 'Nous n’avons pas pu analyser cet examen. Réessayez plus tard ou contactez votre établissement.');
      setError(msg);
      showToast({ title: 'Analyse impossible', message: msg, variant: 'error' });
    } finally {
      setAnalyzing(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-24 rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="skeleton h-96 rounded-2xl" />
          <div className="skeleton h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-700">
        {error || 'Examen introuvable'}
      </div>
    );
  }

  const latestImage = exam.images?.[0];

  return (
    <div className="space-y-6">
      {/* Header & Stepper */}
      <div className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to={`/patients/${exam.patientId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Retour à la fiche patient
            </Link>
            <div className="flex flex-wrap items-center gap-3 mt-1">
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Examen #{exam.id} — {getModalityLabel(exam.modality)}
              </h1>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              {exam.clinicalNotes || 'Sans notes cliniques renseignées'}
            </p>
          </div>

        </div>

        {/* Clinical Workflow Stepper */}
        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          {[
            { num: '1', label: 'Ajouter la radiographie', done: Boolean(latestImage) },
            { num: '2', label: 'Vérifier l’image', done: Boolean(latestImage) },
            { num: '3', label: 'Consulter le résultat', done: exam.status === 'ANALYZED' },
          ].map((step) => (
            <div
              key={step.num}
              className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                step.done
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700">
                  {step.num}
                </span>
              )}
              <span className="truncate">{step.label}</span>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Card */}
        <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ImagePlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Importer une radiographie</h2>
              <p className="text-xs text-slate-500">Radiographie au format PNG ou JPEG, 10 Mo maximum.</p>
            </div>
          </div>

          <form onSubmit={handleUpload} className="space-y-4">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-all ${
                dragActive
                  ? 'border-brand-500 bg-brand-50/70'
                  : 'border-slate-300 bg-slate-50/70 hover:border-brand-400 hover:bg-brand-50/30'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm text-brand-600">
                <Upload className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Glissez-déposez une radiographie ou cliquez pour parcourir
                </p>
              </div>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {previewUrl && (
              <div className="rounded-2xl border border-slate-200 overflow-hidden xray-viewport p-3 space-y-2">
                <img src={previewUrl} alt="Aperçu radio" className="max-h-64 mx-auto rounded-xl object-contain" />
                <div className="text-center text-xs text-slate-300">
                  {selectedFile?.name}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="btn-secondary w-full border-slate-300 bg-slate-900 text-white hover:bg-slate-800 hover:text-white"
            >
              <Upload className="h-4 w-4" />
              {uploading ? 'Enregistrement en cours...' : 'Enregistrer la radiographie'}
            </button>
          </form>
        </div>

        {/* Exam analysis */}
        <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
                  <Brain className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">2. Analyser l’examen</h2>
                  <p className="text-xs text-slate-500">Un résultat sera préparé pour validation par le médecin.</p>
                </div>
              </div>
              {latestImage && (
                <span className="badge badge-medical">Prêt</span>
              )}
            </div>

            {latestImage ? (
              <div className="space-y-3">
                <div className="rounded-2xl overflow-hidden xray-viewport p-3 border border-slate-800">
                  <AuthenticatedImage
                    src={latestImage.contentUrl}
                    alt={latestImage.originalFilename}
                    className="max-h-64 w-full rounded-xl object-contain"
                  />
                </div>
                <div className="text-xs text-slate-500 px-1 truncate">
                  {latestImage.originalFilename}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 py-20 px-6 text-center space-y-2">
                <Sparkles className="h-8 w-8 text-slate-300 mx-auto" />
                <div className="text-sm font-medium text-slate-500">Aucun cliché disponible</div>
                <p className="text-xs text-slate-400">
                  Ajoutez d’abord une radiographie pour pouvoir analyser l’examen.
                </p>
              </div>
            )}
          </div>

          {existingResult ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900 space-y-1">
                <div className="font-bold">Analyse IA déjà effectuée</div>
                <div>
                  Résultat : <strong>{getPredictionLabel(existingResult.prediction)}</strong> (
                  {(existingResult.confidence * 100).toFixed(1)} %)
                </div>
              </div>
              <Link to={`/results/${existingResult.id}`} className="btn-primary w-full py-3">
                Consulter l’analyse IA <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {analyzing && (
                <div className="rounded-xl border border-brand-200 bg-brand-50/70 px-3.5 py-2.5 text-xs text-brand-800 flex items-center gap-2.5">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0 text-brand-600" />
                  <span>Analyse de la radiographie, carte Grad-CAM et explication RAG Llama 3.2 en cours...</span>
                </div>
              )}
              <button
                type="button"
                disabled={!latestImage || analyzing}
                onClick={handleAnalyze}
                className="btn-primary w-full py-3"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {analyzing ? 'Analyse en cours...' : 'Analyser la radiographie'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
