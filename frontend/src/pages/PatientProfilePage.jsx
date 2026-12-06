import { useEffect, useState } from 'react';
import {
  Calendar,
  HeartPulse,
  Info,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function PatientProfilePage() {
  const { user } = useAuth();
  const [patient, setPatient] = useState(null);
  const [record, setRecord] = useState(null);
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
    ])
      .then(([pRes, mRes]) => {
        setPatient(pRes.data);
        setRecord(mRes.data);
      })
      .catch((err) => setError(getApiErrorMessage(err, 'Impossible de charger vos informations personnelles')))
      .finally(() => setLoading(false));
  }, [user?.patientId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-28 rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="skeleton h-64 rounded-2xl" />
          <div className="skeleton h-64 rounded-2xl" />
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

  const genderLabel =
    patient?.gender === 'M' ? 'Masculin' : patient?.gender === 'F' ? 'Féminin' : patient?.gender || 'Non renseigné';

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-sidebar-gradient p-6 sm:p-8 text-white shadow-card-hover relative overflow-hidden">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-medical-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-medical-200 ring-1 ring-white/15">
              <ShieldCheck className="h-3.5 w-3.5" /> Vérification du profil patient
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Informations personnelles
            </h1>
            <p className="text-sm text-slate-300">
              Vérifiez vos coordonnées et les informations de votre dossier clinique{' '}
              <span className="font-mono font-bold text-white">{patient?.patientCode}</span>.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Identité &amp; Coordonnées</h2>
              <p className="text-xs text-slate-500">Données administratives associées à votre compte</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="text-[11px] font-bold uppercase text-slate-400">Nom complet</div>
              <div className="mt-1 font-bold text-slate-900">
                {patient ? `${patient.firstName} ${patient.lastName}` : user.fullName}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="text-[11px] font-bold uppercase text-slate-400">Code dossier</div>
              <div className="mt-1 font-mono font-bold text-brand-700">
                {patient?.patientCode || 'Non renseigné'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
                <Calendar className="h-3.5 w-3.5" /> Année de naissance
              </div>
              <div className="mt-1 font-semibold text-slate-900">
                {patient?.birthYear || 'Non renseignée'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="text-[11px] font-bold uppercase text-slate-400">Genre</div>
              <div className="mt-1 font-semibold text-slate-900">{genderLabel}</div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100 sm:col-span-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
                <Mail className="h-3.5 w-3.5" /> Adresse email
              </div>
              <div className="mt-1 font-semibold text-slate-900">
                {patient?.email || user?.email || 'Non renseignée'}
              </div>
            </div>

            {patient?.phone && (
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100 sm:col-span-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400">
                  <Phone className="h-3.5 w-3.5" /> Téléphone
                </div>
                <div className="mt-1 font-semibold text-slate-900">{patient.phone}</div>
              </div>
            )}

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100 sm:col-span-2">
              <div className="text-[11px] font-bold uppercase text-slate-400">Identifiant de connexion</div>
              <div className="mt-1 font-mono text-xs font-semibold text-slate-700">{user?.username}</div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Informations médicales de référence</h2>
              <p className="text-xs text-slate-500">Enregistrées par l'équipe médicale</p>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="text-[11px] font-bold uppercase text-slate-400">Groupe sanguin</div>
              <div className="mt-1 font-bold text-slate-900">{record?.bloodGroup || 'Non renseigné'}</div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="text-[11px] font-bold uppercase text-slate-400">Allergies connues</div>
              <div className="mt-1 text-slate-700">{record?.allergies || 'Aucune allergie signalée'}</div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <div className="text-[11px] font-bold uppercase text-slate-400">Antécédents &amp; Traitements</div>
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

          <div className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50/70 px-4 py-3 text-xs text-brand-900 leading-relaxed">
            <Info className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
            <div>
              Si vous constatez une erreur dans vos informations personnelles ou médicales, veuillez contacter votre médecin ou le secrétariat médical pour procéder à la mise à jour.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
