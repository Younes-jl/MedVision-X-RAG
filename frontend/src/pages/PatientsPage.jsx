import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Edit3,
  FolderOpen,
  Plus,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

const EMPTY_FORM = { firstName: '', lastName: '', birthYear: 1985, gender: 'M', email: '' };

function getPatientInitials(p) {
  return `${(p.firstName?.[0] || '').toUpperCase()}${(p.lastName?.[0] || '').toUpperCase()}` || 'PT';
}

export function PatientsPage() {
  const { showToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadPatients(q = query, archived = includeArchived) {
    setLoading(true);
    setError('');
    try {
      const { data } = await apiClient.get('/api/patients', {
        params: { q: q || undefined, includeArchived: archived },
      });
      setPatients(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors du chargement des patients'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPatients('', includeArchived);
  }, [includeArchived]);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  }

  function openEdit(patient) {
    setEditingId(patient.id);
    setForm({
      firstName: patient.firstName,
      lastName: patient.lastName,
      birthYear: patient.birthYear,
      gender: patient.gender,
      email: patient.email || '',
    });
    setShowModal(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const payload = {
      ...form,
      birthYear: Number(form.birthYear),
      email: form.email?.trim() || null,
    };
    try {
      if (editingId) {
        await apiClient.put(`/api/patients/${editingId}`, payload);
        showToast({
          title: 'Dossier mis à jour',
          message: `${payload.firstName} ${payload.lastName} a été modifié.`,
          variant: 'success',
        });
      } else {
        await apiClient.post('/api/patients', payload);
        showToast({
          title: 'Nouveau patient enregistré',
          message: `${payload.firstName} ${payload.lastName} est prêt pour un examen.`,
          variant: 'success',
        });
      }
      setShowModal(false);
      await loadPatients();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Échec de sauvegarde du patient');
      setError(msg);
      showToast({ title: 'Erreur de sauvegarde', message: msg, variant: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleArchive(patient) {
    try {
      const nextArchived = !patient.archived;
      await apiClient.patch(`/api/patients/${patient.id}/archive`, null, {
        params: { archived: nextArchived },
      });
      showToast({
        title: nextArchived ? 'Dossier archivé' : 'Dossier restauré',
        message: `${patient.firstName} ${patient.lastName} (${patient.patientCode})`,
        variant: 'info',
      });
      await loadPatients();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de modifier le statut d’archivage'));
    }
  }

  const activeCount = patients.filter((p) => !p.archived).length;
  const archivedCount = patients.filter((p) => p.archived).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Dossiers Patients</h1>
          <p className="text-sm text-slate-500">
            Gestion clinique centralisée, recherche rapide et archivage sécurisé
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" /> Nouveau patient
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Search & Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 border border-slate-200/80 shadow-card">
        <div className="flex flex-1 min-w-[260px] items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadPatients(e.target.value, includeArchived);
              }}
              placeholder="Rechercher par nom, prénom ou identifiant P-..."
              className="input-field pl-10"
            />
          </div>
          <button
            type="button"
            onClick={() => loadPatients(query, includeArchived)}
            className="btn-secondary py-2.5"
          >
            Rechercher
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs font-semibold">
            <span className="badge badge-active">{activeCount} Actifs</span>
            {includeArchived && <span className="badge badge-archived">{archivedCount} Archivés</span>}
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 transition-colors">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Inclure archivés
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton h-14 w-full" />
            ))}
          </div>
        ) : patients.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Users className="h-6 w-6" />
            </div>
            <div className="text-sm font-semibold text-slate-800">Aucun patient trouvé</div>
            <p className="text-xs text-slate-400">
              Modifiez votre recherche ou créez un nouveau dossier patient.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-header">
                <tr>
                  <th className="px-6 py-3.5">Patient</th>
                  <th className="px-6 py-3.5">Code Clinique</th>
                  <th className="px-6 py-3.5">Naissance</th>
                  <th className="px-6 py-3.5">Genre</th>
                  <th className="px-6 py-3.5">Statut</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id} className="table-row">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-100 to-medical-100 text-xs font-bold text-brand-700">
                          {getPatientInitials(p)}
                        </div>
                        <Link
                          to={`/patients/${p.id}`}
                          className="font-semibold text-slate-900 hover:text-brand-600 transition-colors"
                        >
                          {p.firstName} {p.lastName}
                        </Link>
                        {p.email && <div className="text-xs text-slate-400">{p.email}</div>}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                        {p.patientCode}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-600 font-medium">{p.birthYear}</td>
                    <td className="px-6 py-4 text-slate-600">{p.gender}</td>
                    <td className="px-6 py-4">
                      <span className={`badge ${p.archived ? 'badge-archived' : 'badge-active'}`}>
                        {p.archived ? 'Archivé' : 'Actif'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/patients/${p.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition-colors"
                        >
                          <FolderOpen className="h-3.5 w-3.5" /> Dossier
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Éditer
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchive(p)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            p.archived
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                          }`}
                        >
                          {p.archived ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" /> Restaurer
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" /> Archiver
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm px-4 animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl border border-slate-200 animate-slide-up">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? 'Modifier le dossier patient' : 'Créer un dossier patient'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Prénom
                </label>
                <input
                  type="text"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  className="input-field"
                  placeholder="Ex : Amina"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Nom
                </label>
                <input
                  type="text"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  className="input-field"
                  placeholder="Ex : Benali"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  E-mail du patient (facultatif, pour partager les comptes-rendus)
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input-field"
                  placeholder="patient@exemple.fr"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Année de naissance
                  </label>
                  <input
                    type="number"
                    min={1900}
                    max={2100}
                    required
                    value={form.birthYear}
                    onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Genre
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="input-field"
                  >
                    <option value="M">Masculin (M)</option>
                    <option value="F">Féminin (F)</option>
                    <option value="OTHER">Autre</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-secondary"
                >
                  Annuler
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
