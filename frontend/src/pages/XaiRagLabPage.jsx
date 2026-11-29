import { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  CheckCircle2,
  Cpu,
  FileSearch,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const ARCHITECTURES = [
  {
    name: 'SimpleCNN',
    tag: 'Baseline 4 blocs',
    xai: 'Grad-CAM (conv4)',
    color: 'border-sky-200 bg-sky-50/50',
    badge: 'bg-sky-100 text-sky-700',
    desc: 'Architecture convolutionnelle légère à 4 blocs (32→256 canaux) avec BatchNorm et Global Average Pooling.',
  },
  {
    name: 'ResNet-18',
    tag: 'Réseau Résiduel',
    xai: 'Grad-CAM (layer4)',
    color: 'border-brand-200 bg-brand-50/50',
    badge: 'bg-brand-100 text-brand-700',
    desc: 'Backbone pré-entraîné à connexions résiduelles résistant au gradient vanishing, haute précision clinique.',
  },
  {
    name: 'ViT-Tiny',
    tag: 'Vision Transformer',
    xai: 'Attention Rollout (12 couches)',
    color: 'border-medical-200 bg-medical-50/50',
    badge: 'bg-medical-100 text-medical-700',
    desc: 'Transformer par patchs 16×16 capturant le contexte global thoracique avec agrégation matricielle Abnar & Zuidema.',
  },
];

export function XaiRagLabPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [registeredModels, setRegisteredModels] = useState([]);
  const [aiHealth, setAiHealth] = useState(null);
  const [aiMetrics, setAiMetrics] = useState(null);

  const [prediction, setPrediction] = useState('PNEUMONIA');
  const [confidence, setConfidence] = useState(0.92);
  const [heatmapRegion, setHeatmapRegion] = useState('lobe inférieur droit');
  const [noiseLevel, setNoiseLevel] = useState('none');

  const [runningRag, setRunningRag] = useState(false);
  const [ragResult, setRagResult] = useState(null);
  const [nliResult, setNliResult] = useState(null);
  const [ragError, setRagError] = useState('');

  useEffect(() => {
    apiClient
      .get('/api/results/models')
      .then((res) => setRegisteredModels(res.data || []))
      .catch(() => {});

    if (isAdmin) {
      Promise.allSettled([
        apiClient.get('/api/ai/health'),
        apiClient.get('/api/ai/metrics'),
      ]).then(([hRes, mRes]) => {
        if (hRes.status === 'fulfilled') setAiHealth(hRes.value.data);
        if (mRes.status === 'fulfilled') setAiMetrics(mRes.value.data);
      });
    }
  }, [isAdmin]);

  async function handleRunRagAndNli(e) {
    e.preventDefault();
    setRunningRag(true);
    setRagError('');
    setRagResult(null);
    setNliResult(null);

    try {
      const explainRes = await apiClient.post('/api/ai/explain', {
        prediction,
        confidence: Number(confidence),
        heatmap_region: heatmapRegion,
        noise_level: noiseLevel,
      });
      const explained = explainRes.data;
      setRagResult(explained);

      const verifyRes = await apiClient.post('/api/ai/verify', {
        explanation: explained.explanation || '',
        references: explained.references || explained.citations || [],
        prediction,
        confidence: Number(confidence),
      });
      setNliResult(verifyRes.data);

      showToast({
        title: 'Synthèse RAG & Vérification NLI terminées',
        message: `Statut NLI : ${verifyRes.data?.status || 'VÉRIFIÉ'}`,
        variant: 'success',
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Erreur lors de l’appel RAG / NLI');
      setRagError(msg);
      showToast({ title: 'Appel RAG impossible', message: msg, variant: 'error' });
    } finally {
      setRunningRag(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl bg-sidebar-gradient p-6 sm:p-8 text-white shadow-card-hover relative overflow-hidden">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-medical-200 ring-1 ring-white/15">
              <Sparkles className="h-3.5 w-3.5" /> Module Recherche PFA — IA Explicable & RAG
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Laboratoire XAI, RAG Hybride & Vérificateur NLI
            </h1>
            <p className="text-sm text-slate-300">
              Benchmark multi-architectures sans fuite patient (StratifiedGroupKFold), cartes de saillance
              Grad-CAM / Attention Rollout et ancrage documentaire anti-hallucination.
            </p>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap gap-3">
              <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15 backdrop-blur-sm">
                <div className="text-[11px] uppercase tracking-wider text-slate-300">Statut FastAPI</div>
                <div className="mt-1 flex items-center gap-2 font-bold text-sm">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      aiHealth?.status === 'UP' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  {aiHealth?.status || 'Hors ligne / Non connecté'}
                </div>
              </div>
              {aiMetrics && (
                <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15 backdrop-blur-sm">
                  <div className="text-[11px] uppercase tracking-wider text-slate-300">Latence Moyenne</div>
                  <div className="mt-1 font-mono font-bold text-sm text-medical-200">
                    {aiMetrics.avgLatencyMs} ms ({aiMetrics.predictions} inf.)
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3 Models Comparison Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {ARCHITECTURES.map((arch) => (
          <div
            key={arch.name}
            className={`rounded-2xl border p-5 shadow-card transition-all hover:shadow-card-hover ${arch.color}`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-lg font-extrabold text-slate-900">{arch.name}</h3>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${arch.badge}`}>
                {arch.tag}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">{arch.desc}</p>
            <div className="flex items-center gap-2 rounded-xl bg-white/90 px-3 py-2 border border-slate-200/70 text-xs font-semibold text-slate-700">
              <Cpu className="h-4 w-4 text-brand-500 shrink-0" />
              <span>Méthode XAI : {arch.xai}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive RAG + NLI Playground */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Brain className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Testeur RAG Hybride & NLI</h2>
                <p className="text-xs text-slate-500">Pipeline BM25 + MiniLM + RRF + DeBERTa</p>
              </div>
            </div>
            {!isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 border border-amber-200">
                <Lock className="h-3 w-3" /> ADMIN requis
              </span>
            )}
          </div>

          <form onSubmit={handleRunRagAndNli} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Prédiction
                </label>
                <select
                  value={prediction}
                  onChange={(e) => setPrediction(e.target.value)}
                  className="input-field"
                >
                  <option value="PNEUMONIA">PNEUMONIA</option>
                  <option value="NORMAL">NORMAL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Confiance (0 - 1)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.01}
                  value={confidence}
                  onChange={(e) => setConfidence(e.target.value)}
                  className="input-field font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Région focale Grad-CAM / Rollout
              </label>
              <input
                type="text"
                value={heatmapRegion}
                onChange={(e) => setHeatmapRegion(e.target.value)}
                className="input-field"
                placeholder="Ex : lobe inférieur droit"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Niveau de perturbation clinique
              </label>
              <select
                value={noiseLevel}
                onChange={(e) => setNoiseLevel(e.target.value)}
                className="input-field"
              >
                <option value="none">Aucun bruit (cliché nominal)</option>
                <option value="low">Faible (artefact léger)</option>
                <option value="medium">Modéré (bruit / flou clinique)</option>
                <option value="high">Élevé (cliché dégradé)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={!isAdmin || runningRag}
              className="btn-primary w-full"
            >
              <Zap className="h-4 w-4" />
              {runningRag ? 'Génération RAG & Contrôle NLI...' : 'Exécuter /explain + /verify'}
            </button>

            {!isAdmin && (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                La passerelle API Gateway restreint les appels directs <code>/api/ai/**</code> au rôle{' '}
                <strong>ADMIN</strong> pour la sécurité en production.
              </p>
            )}
          </form>
        </div>

        {/* RAG + NLI Output Panel */}
        <div className="lg:col-span-7 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
                <FileSearch className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Sortie RAG & Audit NLI</h2>
                <p className="text-xs text-slate-500">Passages médicaux récupérés et validation d'entailment</p>
              </div>
            </div>
            {nliResult?.status && (
              <span className="badge badge-normal">
                <ShieldCheck className="h-3.5 w-3.5" /> {nliResult.status}
              </span>
            )}
          </div>

          {ragError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-700">
              {ragError}
            </div>
          )}

          {ragResult ? (
            <div className="space-y-4 animate-fade-in">
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {ragResult.explanation}
              </div>

              {(ragResult.citations || ragResult.references)?.length > 0 && (
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Sources médicales récupérées (RRF)
                  </div>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {(ragResult.citations || ragResult.references).map((ref, idx) => (
                      <div
                        key={ref.id || idx}
                        className="rounded-xl border border-slate-200/80 bg-white p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-800">
                          <span className="text-brand-700">
                            [{ref.id || `D0${idx + 1}`}] {ref.title || ref.source}
                          </span>
                          {ref.score !== undefined && (
                            <span className="font-mono text-medical-600">
                              Score : {Number(ref.score).toFixed(4)}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 line-clamp-2">{ref.text || ref.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {nliResult && (
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-xs text-emerald-900 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      Vérification anti-hallucination : {nliResult.status}
                      {nliResult.supportedClaims !== undefined &&
                        ` (${nliResult.supportedClaims}/${nliResult.totalClaims} assertions étayées)`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-16 text-center space-y-2 text-sm text-slate-400">
              <Activity className="h-8 w-8 mx-auto text-slate-300" />
              <p>Lancez une requête RAG à gauche pour visualiser les citations [Dxx] et le score NLI.</p>
            </div>
          )}
        </div>
      </div>

      {/* Registered Models in DB */}
      {registeredModels.length > 0 && (
        <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            Modèles enregistrés dans Analysis-Service
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {registeredModels.map((m) => (
              <div
                key={m.id || `${m.name}-${m.version}`}
                className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-slate-900 text-sm">{m.name}</div>
                  <div className="font-mono text-xs text-slate-500">v{m.version}</div>
                </div>
                <span className="badge badge-active">{m.active ? 'Actif' : 'Inactif'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
