import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AuthenticatedImage } from '../components/AuthenticatedImage';

export function ResultDetailPage() {
  const { id } = useParams();
  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setError('');
    apiClient
      .get(`/api/results/${id}/details`)
      .then((res) => setDetails(res.data))
      .catch((err) => setError(getApiErrorMessage(err, 'Impossible de charger le résultat')))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="text-sm text-slate-500">Chargement de l'analyse...</div>;
  if (!details) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
        {error || 'Résultat introuvable'}
      </div>
    );
  }

  const { result, exam, patient, warnings = [] } = details;
  const heatmapSrc = result.heatmapBase64
    ? result.heatmapBase64.startsWith('data:')
      ? result.heatmapBase64
      : `data:image/png;base64,${result.heatmapBase64}`
    : null;
  const isPneumonia = result.prediction === 'PNEUMONIA';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/results" className="text-xs font-medium text-sky-600 hover:underline">
            ← Retour aux analyses IA
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Résultat d'analyse #{result.id}
          </h1>
          <p className="text-sm text-slate-500">
            Modèle <span className="font-semibold text-slate-700">{result.modelName}</span> ({result.modelVersion}) · {result.processingTimeMs} ms
          </p>
        </div>
        <span
          className={`rounded-full px-4 py-1.5 text-sm font-bold ${
            isPneumonia ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          {result.prediction} · {(result.confidence * 100).toFixed(2)} %
        </span>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
          <div className="font-semibold mb-1">Dégradation gracieuse (Resilience4j)</div>
          <ul className="list-disc pl-5 space-y-0.5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-sm">
          <div className="text-xs uppercase font-medium text-slate-500">Patient</div>
          {patient ? (
            <div className="mt-2 space-y-1 text-sm">
              <div className="font-semibold text-slate-900">
                <Link to={`/patients/${patient.id}`} className="text-sky-600 hover:underline">
                  {patient.firstName} {patient.lastName}
                </Link>
              </div>
              <div className="text-slate-600">Code : {patient.patientCode}</div>
              <div className="text-slate-500">
                Né(e) en {patient.birthYear} · {patient.gender}
              </div>
            </div>
          ) : (
            <div className="mt-2 text-sm text-slate-400">Patient #{result.patientId} (service indisponible)</div>
          )}
        </div>

        <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-sm">
          <div className="text-xs uppercase font-medium text-slate-500">Examen</div>
          {exam ? (
            <div className="mt-2 space-y-1 text-sm">
              <div className="font-semibold text-slate-900">
                <Link to={`/exams/${exam.id}`} className="text-sky-600 hover:underline">
                  Examen #{exam.id} · {exam.modality}
                </Link>
              </div>
              <div className="text-slate-600">Statut : {exam.status}</div>
              <div className="text-slate-500">{exam.clinicalNotes || 'Sans notes cliniques'}</div>
            </div>
          ) : (
            <div className="mt-2 text-sm text-slate-400">Examen #{result.examId} (service indisponible)</div>
          )}
        </div>

        <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-sm">
          <div className="text-xs uppercase font-medium text-slate-500">Explicabilité & Vérification</div>
          <div className="mt-2 space-y-1 text-sm">
            <div className="text-slate-700">
              Zone Grad-CAM : <span className="font-semibold">{result.heatmapRegion || 'Non disponible'}</span>
            </div>
            <div className="text-slate-500">
              Vérification NLI : <span className="font-medium">{result.verificationStatus || 'Optionnelle (P3)'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Radiographie originale</h2>
          {exam?.latestImageId ? (
            <AuthenticatedImage
              src={`/api/exams/images/${exam.latestImageId}/content`}
              alt="Radiographie originale"
              className="w-full max-h-80 rounded-lg bg-black/95 object-contain"
            />
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-400">
              Image originale non disponible
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Carte d'attention Grad-CAM {result.heatmapRegion ? `(${result.heatmapRegion})` : ''}
          </h2>
          {heatmapSrc ? (
            <img
              src={heatmapSrc}
              alt="Heatmap Grad-CAM"
              className="w-full max-h-80 rounded-lg bg-black/95 object-contain"
            />
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-400">
              Aucune carte Grad-CAM générée pour cette inférence
            </div>
          )}
        </div>
      </div>

      {result.explanation && (
        <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-2">Explication clinique (RAG / LLM)</h2>
          <p className="text-sm text-slate-700 whitespace-pre-line">{result.explanation}</p>
        </div>
      )}
    </div>
  );
}
