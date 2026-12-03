import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  HeartPulse,
  Phone,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getPredictionLabel } from '../utils/clinicalLabels';

export function PatientPortalPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [patient, setPatient] = useState(null);
  const [record, setRecord] = useState(null);
  const [results, setResults] = useState([]);
  const [downloadingId, setDownloadingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.patientId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    Promise.all([
      apiClient.get(`/api/patients/${user.patientId}`),
      apiClient.get(`/api/patients/${user.patientId}/medical-record`),
      apiClient.get(`/api/patients/${user.patientId}/results`),
    ])
      .then(([pRes, mRes, rRes]) => {
        setPatient(pRes.data);
        setRecord(mRes.data);
        setResults(rRes.data || []);
      })
      .catch((err) => setError(getApiErrorMessage(err, 'Impossible de charger votre espace santé')))
      .finally(() => setLoading(false));
  }, [user?.patientId]);

  async function handleDownloadPdf(resultId) {
    setDownloadingId(resultId);
    try {
      const response = await apiClient.get(`/api/results/${resultId}/pdf`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `medvision-rapport-${resultId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast({
        title: 'Compte-rendu PDF téléchargé',
        message: `Rapport #${resultId} prêt.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Téléchargement impossible',
        message: getApiErrorMessage(err, 'Impossible de générer le PDF'),
        variant: 'error',
      });
    } finally {
      setDownloadingId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-32 rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="skeleton h-64 rounded-2xl" />
          <div className="lg:col-span-2 skeleton h-64 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!user?.patientId) {
    return (
      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-6 text-sm text-amber-900">
        Votre compte patient n'est pas encore relié à un dossier médical. Contactez votre médecin référent.
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Patient Welcome Banner */}
      <div className="rounded-3xl bg-sidebar-gradient p-6 sm:p-8 text-white shadow-card-hover relative overflow-hidden">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-medical-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-medical-200 ring-1 ring-white/15">
              <ShieldCheck className="h-3.5 w-3.5" /> Espace Patient Confidentiel
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Bonjour, {patient ? `${patient.firstName} ${patient.lastName}` : user.fullName}
            </h1>
            <p className="text-sm text-slate-300">
              Dossier clinique <span className="font-mono font-bold text-white">{patient?.patientCode}</span> · Né(e) en{' '}
              {patient?.birthYear} · {patient?.email || user?.email}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3 text-center ring-1 ring-white/15">
              <div className="text-xl font-extrabold text-medical-200">{results.length}</div>
              <div className="text-[11px] uppercase tracking-wider text-slate-300">Rapports publiés</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Mon Dossier Médical */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Mon Dossier Médical</h2>
                <p className="text-xs text-slate-500">Informations saisies par votre médecin</p>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="text-[11px] font-bold uppercase text-slate-400">Groupe Sanguin</div>
                <div className="mt-1 font-bold text-slate-900">{record?.bloodGroup || 'Non renseigné'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="text-[11px] font-bold uppercase text-slate-400">Allergies connues</div>
                <div className="mt-1 text-slate-700">{record?.allergies || 'Aucune allergie signalée'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="text-[11px] font-bold uppercase text-slate-400">Antécédents & Traitements</div>
                <div className="mt-1 text-slate-700">
                  {record?.chronicConditions || 'Aucun antécédent enregistré'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100 flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-brand-500 shrink-0" />
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400">Contact d'urgence</div>
                  <div className="text-xs font-semibold text-slate-800">
                    {record?.emergencyContact || 'Non renseigné'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Notes cliniques */}
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">Observations médicales</h2>
            </div>

            {record?.notes?.length > 0 ? (
              <div className="space-y-3">
                {record.notes.map((n) => (
                  <div key={n.id} className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-1">
                    <div className="font-bold text-xs text-slate-900">{n.title}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{n.content}</p>
                    <div className="text-[11px] text-slate-400 pt-1">
                      Par {n.authorName} ({n.authorRole})
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Aucune observation médicale publiée.</p>
            )}
          </div>
        </div>

        {/* Comptes-Rendus Publiés */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Mes comptes-rendus médicaux ({results.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Les résultats sont une aide à la lecture et doivent être interprétés par votre médecin.
                </p>
              </div>
            </div>

            {results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-14 px-6 text-center text-sm text-slate-400">
                Aucun compte-rendu publié pour le moment. Vous recevrez un email dès que votre médecin validera votre examen.
              </div>
            ) : (
              <div className="space-y-4">
                {results.map((r) => {
                  const isPneu = r.prediction === 'PNEUMONIA';
                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-extrabold text-slate-900">Compte-Rendu #{r.id}</span>
                          <span className={`badge ${isPneu ? 'badge-pneumonia' : 'badge-normal'}`}>
                            {isPneu ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                            {getPredictionLabel(r.prediction)}
                          </span>
                          <span className="badge badge-medical">Publié par {r.validatedBy || 'Médecin'}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Link
                            to={`/results/${r.id}`}
                            className="btn-secondary py-1.5 px-3 text-xs"
                          >
                            Voir le compte-rendu
                          </Link>
                          <button
                            type="button"
                            disabled={downloadingId === r.id}
                            onClick={() => handleDownloadPdf(r.id)}
                            className="btn-primary py-1.5 px-3 text-xs"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {downloadingId === r.id ? 'Préparation...' : 'Télécharger le compte-rendu'}
                          </button>
                        </div>
                      </div>

                      {r.doctorComment && (
                        <div className="rounded-xl bg-white p-3.5 border border-medical-200/70 text-xs text-slate-700">
                          <span className="font-bold text-medical-700">Conclusion du médecin : </span>
                          {r.doctorComment}
                        </div>
                      )}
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
