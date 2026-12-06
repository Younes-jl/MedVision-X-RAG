import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  Layers,
  Loader2,
  Maximize2,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AuthenticatedImage } from '../components/AuthenticatedImage';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getModalityLabel,
  getPredictionLabel,
  getReportStatusLabel,
} from '../utils/clinicalLabels';

const RAG_SECTION_TITLES = [
  'Synthèse générale',
  'Contexte scientifique',
  "Éléments d'interprétation",
  'Limites et points de vigilance',
];

function stripInternalChunkIds(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\s*\[(?:[a-zA-Z0-9_-]+_page_\d+_chunk_\d+|D\d+(?:_p\d+)?)\]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ \./g, '.')
    .trim();
}

function parseRagSections(explanation) {
  if (!explanation || typeof explanation !== 'string') return null;

  const normalized = stripInternalChunkIds(explanation.replace(/\r\n/g, '\n'));
  const headingRegex =
    /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*{1,2})?(?:\d+[.)]\s*)?(Synth[eè]se g[eé]n[eé]rale|Contexte scientifique|[EÉ]l[eé]ments d['’]interpr[eé]tation|Limites et points de vigilance)(?:\*{1,2})?\s*:?(?:\*{1,2})?\s*/gi;

  const matches = [...normalized.matchAll(headingRegex)];
  if (matches.length < 2) return null;

  const sections = matches.map((match, idx) => {
    const start = match.index + match[0].length;
    const end = idx + 1 < matches.length ? matches[idx + 1].index : normalized.length;
    const rawTitle = match[1].replace(/\*{1,2}/g, '').trim();
    const canonicalTitle =
      RAG_SECTION_TITLES.find(
        (t) => t.toLowerCase() === rawTitle.replace(/’/g, "'").toLowerCase()
      ) || rawTitle;
    const content = normalized
      .slice(start, end)
      .replace(/^\s*[:\-–]\s*/, '')
      .replace(/\*{2}([^*]+)\*{2}/g, '$1')
      .trim();
    return { title: canonicalTitle, content };
  }).filter((s) => s.content.length > 0);

  return sections.length >= 2 ? sections : null;
}

function deduplicateReferences(references) {
  if (!Array.isArray(references)) return [];
  const seen = new Set();
  const unique = [];

  for (const ref of references) {
    if (!ref) continue;
    const title = (ref.title || '').trim();
    const rawSource = (ref.source || '').trim();
    const source = rawSource && !/\.pdf$/i.test(rawSource) ? rawSource : '';
    const category = (ref.category || '').trim();
    if (!title && !source) continue;

    const docKey = (ref.document_id || '').trim().toLowerCase();
    const dedupeKey = docKey || `${title.toLowerCase()}|${source.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    unique.push({ title, category, source });
  }
  return unique;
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
  const [retryingRag, setRetryingRag] = useState(false);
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

  useEffect(() => {
    if (!isStaff || details?.result?.explanationMode !== 'PENDING') return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 60;

    const timer = setInterval(async () => {
      if (cancelled || attempts >= maxAttempts) {
        clearInterval(timer);
        return;
      }
      attempts += 1;
      try {
        const { data } = await apiClient.get(`/api/results/${id}/details`);
        if (!cancelled && data?.result) {
          setDetails(data);
          if (data.result.explanationMode !== 'PENDING') {
            clearInterval(timer);
          }
        }
      } catch {
        // Ignore transient polling errors; next tick will retry
      }
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id, isStaff, details?.result?.explanationMode]);

  async function handleRetryRag() {
    setRetryingRag(true);
    setError('');
    try {
      const { data } = await apiClient.post(`/api/results/${id}/explain`);
      setDetails((prev) => (prev ? { ...prev, result: data } : prev));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de relancer la génération RAG'));
    } finally {
      setRetryingRag(false);
    }
  }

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
        title: targetStatus === 'PUBLISHED' ? 'Compte-rendu partagé' : 'Compte-rendu validé',
        message:
          targetStatus === 'PUBLISHED'
            ? 'Le compte-rendu est maintenant disponible dans l’espace patient.'
            : 'Le compte-rendu a été enregistré.',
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
        message: 'Le compte-rendu a été téléchargé.',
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

  const { result, exam, patient } = details;
  const heatmapSrc = result.heatmapBase64
    ? result.heatmapBase64.startsWith('data:')
      ? result.heatmapBase64
      : `data:image/png;base64,${result.heatmapBase64}`
    : null;
  const isPneumonia = result.prediction === 'PNEUMONIA';
  const originalUrl = exam?.latestImageId ? `/api/exams/images/${exam.latestImageId}/content` : null;
  const valStatus = result.validationStatus || 'DRAFT';
  const statusLabel = getReportStatusLabel(valStatus);
  const resultLabel = getPredictionLabel(result.prediction);
  const modelEvaluations = Array.isArray(result.modelEvaluations) ? result.modelEvaluations : [];
  const uniqueReferences = deduplicateReferences(result.references);
  const ragSections = parseRagSections(result.explanation);
  const isRagPending = isStaff && !result.explanation && result.explanationMode === 'PENDING';
  const formattedDate = result.createdAt
    ? new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(result.createdAt))
    : '—';
  const confidencePct = Number.isFinite(result.confidence)
    ? `${(result.confidence * 100).toFixed(1)} %`
    : '—';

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
              {isPatient ? 'Retour à mon espace santé' : 'Retour à l’historique'}
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Compte-rendu #{result.id}
              </h1>
              <span
                className={`badge ${
                  valStatus === 'PUBLISHED'
                    ? 'badge-medical'
                    : valStatus === 'VALIDATED'
                    ? 'badge-admin'
                    : 'badge-archived'
                }`}
              >
                {statusLabel}
              </span>
              {result.status && (
                <span className="badge badge-archived">
                  Analyse : {result.status}
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" /> {formattedDate}
              </span>
              {result.processingTimeMs > 0 && (
                <span>Temps : {(result.processingTimeMs / 1000).toFixed(1)} s</span>
              )}
              {isStaff && result.heatmapRegion && (
                <span>Zone Grad-CAM : <strong className="text-slate-700">{result.heatmapRegion}</strong></span>
              )}
              {isStaff && result.noiseLevel && (
                <span>
                  Bruit image :{' '}
                  <strong className="text-slate-700">
                    {result.noiseLevel === 'none' ? 'Aucun / Standard' : result.noiseLevel}
                  </strong>
                </span>
              )}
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
                  Analyse IA · {result.prediction}
                </div>
                <div className="text-lg font-extrabold tracking-tight">
                  {resultLabel}
                </div>
                {Number.isFinite(result.confidence) && (
                  <div className="text-xs font-semibold opacity-85">
                    Confiance : {confidencePct}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Metadata Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
              Informations du patient indisponibles.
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
                    Examen #{exam.id} · {getModalityLabel(exam.modality)}
                  </Link>
                ) : (
                  <span>
                    Examen #{exam.id} · {getModalityLabel(exam.modality)}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {exam.clinicalNotes || 'Sans notes cliniques'}
              </div>
            </div>
          ) : (
            <div className="mt-2.5 text-sm text-slate-400">
              Informations de l’examen indisponibles.
            </div>
          )}
        </div>

      </div>

      {isStaff && (
        <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Comparaison des modèles</h2>
              <p className="text-xs text-slate-500">
                Résultats des modèles disponibles pour cette radiographie.
              </p>
            </div>
          </div>

          {modelEvaluations.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {modelEvaluations.map((evaluation) => {
                const isAvailable = evaluation.status === 'COMPLETED';
                return (
                  <div
                    key={evaluation.modelName}
                    className={`rounded-xl border p-4 ${
                      isAvailable
                        ? 'border-slate-200 bg-slate-50/70'
                        : 'border-amber-200 bg-amber-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{evaluation.modelName}</h3>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          isAvailable
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isAvailable ? 'Évalué' : 'Indisponible'}
                      </span>
                    </div>
                    {isAvailable ? (
                      <>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {getPredictionLabel(evaluation.prediction)}
                        </p>
                        {Number.isFinite(evaluation.confidence) && (
                          <p className="mt-1 text-xs text-slate-600">
                            Confiance : <strong>{(evaluation.confidence * 100).toFixed(1)} %</strong>
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-3 text-xs leading-5 text-amber-900">
                        {evaluation.message || 'Aucun résultat disponible pour ce modèle.'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-800">
                {result.modelName || 'Modèle utilisé'} · {resultLabel}
              </p>
              {Number.isFinite(result.confidence) && (
                <p className="mt-1 text-xs text-slate-600">
                  Confiance : <strong>{(result.confidence * 100).toFixed(1)} %</strong>
                </p>
              )}
              <p className="mt-2 text-xs text-slate-500">
                Le comparatif multi-modèles n’était pas enregistré pour cette analyse.
              </p>
            </div>
          )}

          <p className="text-xs leading-5 text-slate-500">
            Le score de confiance concerne cette image; ce n’est pas la précision statistique du modèle sur un jeu de test.
            Les résultats restent à valider par un professionnel de santé.
          </p>
        </section>
      )}

      {/* Exam images */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Eye className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Images de l’examen
              </h2>
              <p className="text-xs text-slate-500">
                {isStaff
                  ? 'L’aide visuelle complète la lecture et ne remplace pas l’avis médical.'
                  : 'Radiographie associée à votre examen.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isStaff && heatmapSrc && (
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
                  <Layers className="h-3.5 w-3.5" /> Comparer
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

            {isStaff && heatmapSrc && (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                <Maximize2 className="h-3.5 w-3.5" /> Agrandir
              </button>
            )}
          </div>
        </div>

        {isStaff ? (
          viewMode === 'overlay' && heatmapSrc ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3 border border-slate-200/70">
                <span className="text-xs font-semibold text-slate-700">
                  Intensité de l’aide visuelle : <strong className="text-brand-600">{heatmapOpacity}%</strong>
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
                  alt="Aide visuelle superposée à la radiographie"
                  style={{ opacity: heatmapOpacity / 100 }}
                  className="pointer-events-none absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] rounded-xl object-contain transition-opacity duration-150"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-600">Radiographie thoracique</div>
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
                <div className="text-xs font-semibold text-slate-600">Aide visuelle de lecture</div>
                <div className="rounded-2xl overflow-hidden xray-viewport p-3 border border-slate-800">
                  {heatmapSrc ? (
                    <img
                      src={heatmapSrc}
                      alt="Aide visuelle de lecture"
                      className="w-full h-80 rounded-xl object-contain"
                    />
                  ) : (
                    <div className="h-80 flex items-center justify-center text-sm text-slate-400">
                      Aucune aide visuelle disponible pour cet examen
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        ) : (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-600">Radiographie thoracique</div>
            <div className="rounded-2xl overflow-hidden xray-viewport p-3 border border-slate-800">
              {originalUrl ? (
                <AuthenticatedImage
                  src={originalUrl}
                  alt="Radiographie associée à votre examen"
                  className="w-full h-80 rounded-xl object-contain"
                />
              ) : (
                <div className="h-80 flex items-center justify-center text-sm text-slate-400">
                  Image originale non disponible
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* RAG + Llama 3.2 Clinical Explanation */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Explication clinique IA (Llama 3.2 + RAG)
              </h2>
              <p className="text-xs text-slate-500">
                Synthèse générée à partir du corpus scientifique médical indexé.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {result.explanationMode && (
              <span className="badge badge-medical">
                {result.explanationMode === 'llm_rag'
                  ? 'Llama 3.2 + RAG'
                  : result.explanationMode === 'PENDING'
                  ? 'Génération en cours...'
                  : result.explanationMode === 'FAILED'
                  ? 'Explication indisponible'
                  : 'Synthèse RAG structurée'}
              </span>
            )}
            {isStaff && result.verificationStatus && result.verificationStatus !== 'PENDING' && (
              <span
                className={`badge ${
                  result.verificationStatus === 'VERIFIED'
                    ? 'badge-normal'
                    : result.verificationStatus === 'CONTRADICTED'
                    ? 'badge-pneumonia'
                    : 'badge-archived'
                }`}
              >
                NLI : {result.verificationStatus}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 leading-relaxed">
          <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Analyse indicative générée par l’IA :</strong> ce résultat ne constitue pas un diagnostic médical
            définitif et doit être validé par le médecin. Les éléments issus des références scientifiques ne doivent pas
            être interprétés comme des signes observés sur la radiographie sans vérification visuelle.
          </div>
        </div>

        {isRagPending ? (
          <div className="flex items-center gap-3.5 rounded-2xl border border-medical-200 bg-medical-50/50 p-5 text-sm text-slate-700">
            <Loader2 className="h-5 w-5 animate-spin text-medical-600 shrink-0" />
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900">
                L’explication clinique IA (Llama 3.2 + RAG) est en cours de génération...
              </div>
              <div className="text-xs text-slate-500">
                Le résultat de classification et la carte Grad-CAM sont déjà disponibles ci-dessus. Cette section se mettra à jour automatiquement.
              </div>
            </div>
          </div>
        ) : result.explanation ? (
          ragSections ? (
            <div className="grid grid-cols-1 gap-3.5">
              {ragSections
                .filter((section) => isStaff || section.title !== 'Limites et points de vigilance')
                .map((section, index) => (
                <div
                  key={section.title}
                  className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4 sm:p-5 space-y-1.5"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
                    {index + 1}. {section.title}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {section.content}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-5 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {stripInternalChunkIds(result.explanation)}
            </div>
          )
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400 space-y-3">
            <div>Aucune explication RAG disponible pour cette analyse.</div>
            {isStaff && (
              <button
                type="button"
                onClick={handleRetryRag}
                disabled={retryingRag}
                className="btn-secondary inline-flex items-center gap-2 text-xs"
              >
                {retryingRag ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {retryingRag ? 'Relance en cours...' : 'Régénérer l’explication RAG'}
              </button>
            )}
          </div>
        )}

        {uniqueReferences.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <BookOpen className="h-3.5 w-3.5 text-brand-600" />
              Références scientifiques utilisées ({uniqueReferences.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {uniqueReferences.map((ref, index) => (
                <div
                  key={`${ref.title}-${ref.source}-${index}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                      {ref.title || 'Document scientifique'}
                    </h4>
                    {ref.category && (
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200 shrink-0">
                        {ref.category}
                      </span>
                    )}
                  </div>
                  {ref.source && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Source : {ref.source}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Doctor Validation & Publication Panel */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isStaff ? 'Compte-rendu médical' : 'Avis de votre médecin'}
              </h2>
              <p className="text-xs text-slate-500">
                {isStaff
                  ? 'Faites valider le compte-rendu avant de le partager avec le patient.'
                  : 'Ce compte-rendu a été partagé par votre médecin.'}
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
                  Adresse e-mail du patient
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="Adresse e-mail"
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
                  Enregistrer sans publier
                </button>
                <button
                  type="button"
                  disabled={validating}
                  onClick={() => handleValidate('PUBLISHED')}
                  className="btn-medical text-xs"
                >
                  <Send className="h-4 w-4" />
                  {validating ? 'Enregistrement...' : 'Valider et partager au patient'}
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

      {/* Image zoom */}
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
                <h3 className="text-base font-bold">Aide visuelle de lecture</h3>
                <p className="text-xs text-slate-400">
                  {resultLabel}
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
              <img src={heatmapSrc} alt="Aide visuelle de lecture" className="max-h-[75vh] object-contain rounded-xl" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
