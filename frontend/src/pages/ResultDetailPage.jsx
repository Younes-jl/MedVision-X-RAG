import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Layers,
  Maximize2,
  Send,
  ShieldCheck,
  Sliders,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AuthenticatedImage } from '../components/AuthenticatedImage';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function renderHighlightedExplanation(text) {
  if (!text) return null;
  const parts = text.split(/(\[D\d{2}\])/g);
  return parts.map((part, idx) => {
    if (/^\[D\d{2}\]$/.test(part)) {
      return (
        <span
          key={idx}
          className="inline-flex items-center rounded-md bg-brand-50 px-1.5 py-0.5 mx-0.5 font-mono text-xs font-bold text-brand-700 ring-1 ring-inset ring-brand-200"
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ResultDetailPage() {
  const { id } = useParams();
  const { isStaff, isPatient } = useAuth();
  const { showToast } = useToast();

  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('side-by-side');
  const [heatmapOpacity, setHeatmapOpacity] = useState(70);
  const [zoomOpen, setZoomOpen] = useState(false);

  const [doctorComment, setDoctorComment] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [validating, setValidating] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError('');
    apiClient
      .get(`/api/results/${id}/details`)
      .then((res) => {
        setDetails(res.data);
        setDoctorComment(res.data?.result?.doctorComment || '');
        setRecipientEmail(res.data?.patient?.email || '');
      })
      .catch((err) => setError(getApiErrorMessage(err, 'Impossible de charger le résultat')))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleValidate(targetStatus) {
    setValidating(true);
    try {
      const { data } = await apiClient.patch(`/api/results/${id}/validate`, {
        status: targetStatus,
        doctorComment,
        recipientEmail: recipientEmail.trim() || null,
      });
      setDetails((prev) => (prev ? { ...prev, result: data } : prev));
      showToast({
        title: targetStatus === 'PUBLISHED' ? 'Rapport publié au patient' : 'Analyse validée',
        message:
          targetStatus === 'PUBLISHED'
            ? 'Le compte-rendu est visible dans l’Espace Patient et une notification email a été déclenchée.'
            : 'Le statut clinique est passé à VALIDATED.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Validation impossible',
        message: getApiErrorMessage(err, 'Erreur lors de la validation médicale'),
        variant: 'error',
      });
    } finally {
      setValidating(false);
    }
  }

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      const response = await apiClient.get(`/api/results/${id}/pdf`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `medvision-rapport-${id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast({
        title: 'Rapport PDF téléchargé',
        message: `Fichier medvision-rapport-${id}.pdf généré par OpenPDF.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erreur PDF',
        message: getApiErrorMessage(err, 'Impossible de générer le PDF'),
        variant: 'error',
      });
    } finally {
      setDownloadingPdf(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-32 rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="skeleton h-32 rounded-2xl" />
          <div className="skeleton h-32 rounded-2xl" />
          <div className="skeleton h-32 rounded-2xl" />
        </div>
        <div className="skeleton h-96 rounded-2xl" />
      </div>
    );
  }

  if (!details) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-700">
        {error || 'Résultat introuvable'}
      </div>
    );
  }

  const { result, exam, patient, warnings = [], partial } = details;
  const heatmapSrc = result.heatmapBase64
    ? result.heatmapBase64.startsWith('data:')
      ? result.heatmapBase64
      : `data:image/png;base64,${result.heatmapBase64}`
    : null;
  const isPneumonia = result.prediction === 'PNEUMONIA';
  const confPct = (result.confidence * 100).toFixed(2);
  const originalUrl = exam?.latestImageId ? `/api/exams/images/${exam.latestImageId}/content` : null;
  const valStatus = result.validationStatus || 'DRAFT';

  return (
    <div className="space-y-6">
      {/* Diagnosis Hero Card */}
      <div
        className={`rounded-3xl bg-white p-6 sm:p-7 border transition-all ${
          isPneumonia
            ? 'border-rose-200/80 shadow-glow-rose'
            : 'border-emerald-200/80 shadow-glow-emerald'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <Link
              to={isPatient ? '/patient-portal' : '/results'}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {isPatient ? 'Retour à mon Espace Patient' : 'Retour aux analyses IA'}
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Rapport XAI #{result.id}
              </h1>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                {result.modelName} ({result.modelVersion})
              </span>
              <span
                className={`badge ${
                  valStatus === 'PUBLISHED'
                    ? 'badge-medical'
                    : valStatus === 'VALIDATED'
                    ? 'badge-admin'
                    : 'badge-archived'
                }`}
              >
                {valStatus}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500 font-mono">
                <Clock className="h-3.5 w-3.5" /> {result.processingTimeMs} ms
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="btn-secondary text-xs py-2.5"
            >
              <Download className="h-4 w-4 text-brand-600" />
              {downloadingPdf ? 'Génération...' : 'Télécharger PDF'}
            </button>

            <div
              className={`flex items-center gap-4 rounded-2xl px-5 py-3 border ${
                isPneumonia
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {isPneumonia ? (
                <AlertTriangle className="h-6 w-6 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              )}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                  Prédiction Modèle
                </div>
                <div className="text-lg font-extrabold tracking-tight">
                  {result.prediction} · {confPct} %
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Resilience4j Partial / Fallback Alert */}
      {(warnings.length > 0 || partial) && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-bold mb-1">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Mode dégradé résilient (Resilience4j CircuitBreaker)
          </div>
          <ul className="list-disc pl-6 space-y-0.5 text-xs text-amber-800">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Metadata Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-card">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <User className="h-3.5 w-3.5 text-brand-500" /> Patient
          </div>
          {patient ? (
            <div className="mt-2.5 space-y-1 text-sm">
              <div className="font-bold text-slate-900">
                {isStaff ? (
                  <Link to={`/patients/${patient.id}`} className="text-brand-600 hover:underline">
                    {patient.firstName} {patient.lastName}
                  </Link>
                ) : (
                  <span>
                    {patient.firstName} {patient.lastName}
                  </span>
                )}
              </div>
              <div className="font-mono text-xs text-slate-600">{patient.patientCode}</div>
              <div className="text-xs text-slate-500">
                Né(e) en {patient.birthYear} · Genre {patient.gender}
              </div>
            </div>
          ) : (
            <div className="mt-2.5 text-sm text-slate-400">
              Patient #{result.patientId} (service temporairement indisponible)
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-card">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Stethoscope className="h-3.5 w-3.5 text-medical-500" /> Examen
          </div>
          {exam ? (
            <div className="mt-2.5 space-y-1 text-sm">
              <div className="font-bold text-slate-900">
                {isStaff ? (
                  <Link to={`/exams/${exam.id}`} className="text-brand-600 hover:underline">
                    Examen #{exam.id} · {exam.modality}
                  </Link>
                ) : (
                  <span>
                    Examen #{exam.id} · {exam.modality}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-600">Statut : {exam.status}</div>
              <div className="text-xs text-slate-500 truncate">
                {exam.clinicalNotes || 'Sans notes cliniques'}
              </div>
            </div>
          ) : (
            <div className="mt-2.5 text-sm text-slate-400">
              Examen #{result.examId} (service temporairement indisponible)
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-card">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Explicabilité & NLI
          </div>
          <div className="mt-2.5 space-y-1.5 text-sm">
            <div className="text-xs text-slate-700">
              Zone focale XAI :{' '}
              <span className="font-bold text-slate-900">
                {result.heatmapRegion || 'Non disponible'}
              </span>
            </div>
            <div className="text-xs text-slate-700 flex items-center gap-2">
              <span>Vérification NLI :</span>
              <span className="badge badge-medical">
                {result.verificationStatus || 'VERIFIED / OPTIONNEL'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive XAI Viewer */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Eye className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Inspection Radiologique & Carte de Saillance XAI
              </h2>
              <p className="text-xs text-slate-500">
                Comparez le cliché brut et les régions activées par Grad-CAM / Attention Rollout
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {heatmapSrc && (
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('side-by-side')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    viewMode === 'side-by-side'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" /> Côte à côte
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('overlay')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    viewMode === 'overlay'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sliders className="h-3.5 w-3.5" /> Superposition
                </button>
              </div>
            )}

            {heatmapSrc && (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                <Maximize2 className="h-3.5 w-3.5" /> Zoom HD
              </button>
            )}
          </div>
        </div>

        {viewMode === 'overlay' && heatmapSrc ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700">
                Opacité de la carte thermique XAI : <strong className="text-brand-600">{heatmapOpacity}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={heatmapOpacity}
                onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                className="w-48 sm:w-64 accent-brand-600 cursor-pointer"
              />
            </div>

            <div className="relative mx-auto max-w-xl rounded-2xl overflow-hidden xray-viewport p-4 border border-slate-800">
              {originalUrl && (
                <AuthenticatedImage
                  src={originalUrl}
                  alt="Radiographie originale"
                  className="w-full max-h-[420px] rounded-xl object-contain"
                />
              )}
              <img
                src={heatmapSrc}
                alt="Superposition Grad-CAM"
                style={{ opacity: heatmapOpacity / 100 }}
                className="pointer-events-none absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] rounded-xl object-contain transition-opacity duration-150"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Radiographie thoracique originale</span>
                <span className="font-mono text-slate-400">Entrée réseau</span>
              </div>
              <div className="rounded-2xl overflow-hidden xray-viewport p-3 border border-slate-800">
                {originalUrl ? (
                  <AuthenticatedImage
                    src={originalUrl}
                    alt="Radiographie originale"
                    className="w-full h-80 rounded-xl object-contain"
                  />
                ) : (
                  <div className="h-80 flex items-center justify-center text-sm text-slate-400">
                    Image originale non disponible
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Carte d'attention XAI</span>
                <span className="font-mono text-medical-700 bg-medical-50 px-2 py-0.5 rounded">
                  {result.heatmapRegion || 'Activation globale'}
                </span>
              </div>
              <div className="rounded-2xl overflow-hidden xray-viewport p-3 border border-slate-800">
                {heatmapSrc ? (
                  <img
                    src={heatmapSrc}
                    alt="Heatmap Grad-CAM"
                    className="w-full h-80 rounded-xl object-contain"
                  />
                ) : (
                  <div className="h-80 flex items-center justify-center text-sm text-slate-400">
                    Aucune carte XAI générée pour cette inférence
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Doctor Validation & Publication Panel */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Validation Médicale & Publication Patient
              </h2>
              <p className="text-xs text-slate-500">
                Workflow clinique : DRAFT ➔ VALIDATED ➔ PUBLISHED (avec alerte email patient)
              </p>
            </div>
          </div>
          {result.validatedBy && (
            <span className="badge badge-doctor">
              Validé par {result.validatedBy}
            </span>
          )}
        </div>

        {isStaff ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Conclusion clinique du médecin
              </label>
              <textarea
                rows={3}
                value={doctorComment}
                onChange={(e) => setDoctorComment(e.target.value)}
                placeholder="Ex : Confirmation du foyer pneumonique basal droit. Prescription d'antibiothérapie et contrôle radiologique sous 10 jours."
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Email destinataire (notification publication)
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="patient@medvision.local (par défaut email du dossier)"
                  className="input-field"
                />
              </div>

              <div className="flex flex-wrap gap-2.5 md:justify-end">
                <button
                  type="button"
                  disabled={validating}
                  onClick={() => handleValidate('VALIDATED')}
                  className="btn-secondary text-xs"
                >
                  <CheckCircle2 className="h-4 w-4 text-brand-600" />
                  Valider (Interne)
                </button>
                <button
                  type="button"
                  disabled={validating}
                  onClick={() => handleValidate('PUBLISHED')}
                  className="btn-medical text-xs"
                >
                  <Send className="h-4 w-4" />
                  {validating ? 'Publication...' : 'Valider & Publier au Patient'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-medical-50/60 border border-medical-200 p-4 text-sm text-slate-700">
            <span className="font-bold text-medical-800">Conclusion du médecin : </span>
            {result.doctorComment || 'Validé et publié sans remarque supplémentaire.'}
          </div>
        )}
      </div>

      {/* RAG Clinical Explanation */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Synthèse Clinique & Ancrage RAG Médical
              </h2>
              <p className="text-xs text-slate-500">
                Explication générée par recherche hybride BM25 + Embeddings & contrôlée par NLI
              </p>
            </div>
          </div>
          <span className="badge badge-admin">
            <Brain className="h-3.5 w-3.5" /> RAG + DeBERTa
          </span>
        </div>

        {result.explanation ? (
          <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-5 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
            {renderHighlightedExplanation(result.explanation)}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
            Aucune synthèse RAG enregistrée sur ce résultat.
            {isStaff && (
              <>
                {' '}Testez le moteur complet dans le{' '}
                <Link to="/xai-rag" className="text-brand-600 font-semibold hover:underline">
                  Labo XAI & RAG
                </Link>
                .
              </>
            )}
          </div>
        )}
      </div>

      {/* Zoom HD Modal */}
      {zoomOpen && heatmapSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 animate-fade-in"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="relative max-w-4xl w-full rounded-3xl bg-slate-900 p-6 border border-slate-700 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white mb-4">
              <div>
                <h3 className="text-base font-bold">Vue Haute Définition — Carte XAI</h3>
                <p className="text-xs text-slate-400">
                  Prédiction {result.prediction} ({confPct}%) · Zone : {result.heatmapRegion || 'Globale'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-2xl xray-viewport p-4 flex justify-center">
              <img src={heatmapSrc} alt="Zoom XAI" className="max-h-[75vh] object-contain rounded-xl" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
