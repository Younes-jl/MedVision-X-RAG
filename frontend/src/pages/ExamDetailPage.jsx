import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AuthenticatedImage } from '../components/AuthenticatedImage';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);

export function ExamDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [exam, setExam] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadExam() {
    setLoading(true);
    setError('');
    try {
      const { data } = await apiClient.get(`/api/exams/${id}`);
      setExam(data);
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

  function handleFileChange(e) {
    setError('');
    const file = e.target.files?.[0];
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
      await loadExam();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors de l’envoi de la radiographie'));
    } finally {
      setUploading(false);
    }
  }

  async function handleAnalyze() {
    setAnalyzing(true);
    setError('');
    try {
      const { data } = await apiClient.post(`/api/exams/${id}/analyze`, null, {
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      navigate(`/results/${data.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'L’analyse IA a échoué (vérifiez que ai-service est démarré et qu’un modèle est chargé).'));
    } finally {
      setAnalyzing(false);
    }
  }

  if (loading) return <div className="text-sm text-slate-500">Chargement de l'examen...</div>;
  if (!exam) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
        {error || 'Examen introuvable'}
      </div>
    );
  }

  const latestImage = exam.images?.[0];

  return (
    <div className="space-y-6">
      <div>
        <Link to={`/patients/${exam.patientId}`} className="text-xs font-medium text-sky-600 hover:underline">
          ← Retour à la fiche patient
        </Link>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">
          Examen #{exam.id} — {exam.modality}
        </h1>
        <p className="text-sm text-slate-500">
          Statut : <span className="font-semibold text-slate-800">{exam.status}</span> · {exam.clinicalNotes || 'Sans notes cliniques'}
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-slate-900">1. Importer une radiographie (PNG / JPEG)</h2>
          <form onSubmit={handleUpload} className="space-y-4">
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={handleFileChange}
              className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-sky-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-sky-700 hover:file:bg-sky-100"
            />
            {previewUrl && (
              <div className="rounded-lg border border-slate-200 p-2 bg-slate-50">
                <img src={previewUrl} alt="Aperçu radio" className="max-h-64 mx-auto rounded object-contain" />
              </div>
            )}
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              {uploading ? 'Import en cours...' : 'Envoyer la radiographie'}
            </button>
          </form>
        </div>

        <div className="rounded-xl bg-white p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">2. Lancer l'analyse IA</h2>
            <span className="text-xs font-mono text-slate-400" title="Clé d'idempotence anti-doublon">
              Key: {idempotencyKey.slice(0, 8)}...
            </span>
          </div>

          {latestImage ? (
            <>
              <AuthenticatedImage
                src={latestImage.contentUrl}
                alt={latestImage.originalFilename}
                className="max-h-64 w-full rounded-lg border border-slate-200 bg-black/95 object-contain"
              />
              <div className="text-xs text-slate-500">
                {latestImage.originalFilename} · {latestImage.width}×{latestImage.height} px
              </div>
              <button
                type="button"
                disabled={analyzing}
                onClick={handleAnalyze}
                className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {analyzing ? 'Analyse IA en cours...' : 'Lancer l’analyse IA (Grad-CAM)'}
              </button>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-400">
              Importez d'abord une image thoracique pour activer l'analyse IA.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
