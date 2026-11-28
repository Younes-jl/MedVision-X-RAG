import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';

const EMPTY_FORM = { firstName: '', lastName: '', birthYear: 1985, gender: 'M' };

export function PatientsPage() {
  const [patients, setPatients] = useState([]);
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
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
    });
    setShowModal(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    const payload = { ...form, birthYear: Number(form.birthYear) };
    try {
      if (editingId) {
        await apiClient.put(`/api/patients/${editingId}`, payload);
      } else {
        await apiClient.post('/api/patients', payload);
      }
      setShowModal(false);
      await loadPatients();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Échec de sauvegarde du patient'));
    }
  }

  async function handleToggleArchive(patient) {
    try {
      await apiClient.patch(`/api/patients/${patient.id}/archive`, null, {
        params: { archived: !patient.archived },
      });
      await loadPatients();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de modifier le statut d’archivage'));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patients</h1>
          <p className="text-sm text-slate-500">Gestion des dossiers patients et suivi clinique</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors"
        >
          + Nouveau patient
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 border border-slate-200 shadow-sm">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') loadPatients(e.target.value, includeArchived);
          }}
          placeholder="Rechercher par nom, prénom ou code P-..."
          className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-sky-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => loadPatients(query, includeArchived)}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Rechercher
        </button>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="rounded border-slate-300"
          />
          Inclure archivés
        </label>
      </div>

      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Chargement...</div>
        ) : patients.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">Aucun patient trouvé.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Nom complet</th>
                <th className="px-4 py-3">Naissance</th>
                <th className="px-4 py-3">Genre</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {patients.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{p.patientCode}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <Link to={`/patients/${p.id}`} className="text-sky-700 hover:underline">
                      {p.firstName} {p.lastName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.birthYear}</td>
                  <td className="px-4 py-3 text-slate-600">{p.gender}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        p.archived ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {p.archived ? 'Archivé' : 'Actif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <Link to={`/patients/${p.id}`} className="text-sky-600 hover:underline font-medium">
                      Dossier
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="text-slate-600 hover:text-slate-900 font-medium"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(p)}
                      className="text-amber-700 hover:underline font-medium"
                    >
                      {p.archived ? 'Restaurer' : 'Archiver'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingId ? 'Modifier le patient' : 'Nouveau patient'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Prénom</label>
                <input
                  type="text"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nom</label>
                <input
                  type="text"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Année de naissance</label>
                  <input
                    type="number"
                    min={1900}
                    max={2100}
                    required
                    value={form.birthYear}
                    onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Genre</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="M">M</option>
                    <option value="F">F</option>
                    <option value="OTHER">Autre</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
