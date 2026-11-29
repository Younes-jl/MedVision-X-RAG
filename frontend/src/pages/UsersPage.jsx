import { useEffect, useState } from 'react';
import { ShieldCheck, UserCheck, UserPlus, UserX } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

const EMPTY_USER = {
  username: '',
  password: '',
  fullName: '',
  email: '',
  role: 'DOCTOR',
};

const ROLE_BADGE_CLASSES = {
  ADMIN: 'badge-admin',
  DOCTOR: 'badge-doctor',
  RADIOLOGIST: 'badge-medical',
  TECHNICIAN: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
};

export function UsersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY_USER);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function loadUsers() {
    setLoading(true);
    setError('');
    try {
      const { data } = await apiClient.get('/api/users');
      setUsers(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de charger les comptes utilisateurs'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiClient.post('/api/users', form);
      showToast({
        title: 'Compte utilisateur créé',
        message: `@${form.username} (${form.role}) est prêt.`,
        variant: 'success',
      });
      setForm(EMPTY_USER);
      await loadUsers();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Erreur lors de la création du compte');
      setError(msg);
      showToast({ title: 'Erreur de création', message: msg, variant: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u) {
    try {
      const nextActive = !u.active;
      await apiClient.patch(`/api/users/${u.id}/active`, null, {
        params: { active: nextActive },
      });
      showToast({
        title: nextActive ? 'Compte activé' : 'Compte désactivé',
        message: `${u.fullName} (@${u.username})`,
        variant: nextActive ? 'success' : 'warning',
      });
      await loadUsers();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erreur lors du changement de statut'));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Administration des utilisateurs
          </h1>
          <p className="text-sm text-slate-500">
            Contrôle d'accès RBAC (ADMIN · DOCTOR · RADIOLOGIST · TECHNICIAN)
          </p>
        </div>
        <span className="badge badge-admin">
          <ShieldCheck className="h-3.5 w-3.5" /> Zone Administrateur
        </span>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl bg-white p-6 border border-slate-200/80 shadow-card h-fit">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Nouveau compte</h2>
              <p className="text-xs text-slate-500">Créer un accès clinique sécurisé</p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Identifiant
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="input-field"
                placeholder="dr.karim"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Nom complet
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="input-field"
                placeholder="Dr. Karim El Fassi"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="input-field"
                placeholder="karim@medvision.local"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Mot de passe
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="input-field"
                placeholder="Min. 6 caractères"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Rôle attribué
              </label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="input-field"
              >
                <option value="DOCTOR">DOCTOR — Médecin</option>
                <option value="RADIOLOGIST">RADIOLOGIST — Radiologue</option>
                <option value="TECHNICIAN">TECHNICIAN — Technicien</option>
                <option value="ADMIN">ADMIN — Administrateur</option>
              </select>
            </div>
            <button type="submit" disabled={saving} className="btn-primary w-full">
              <UserPlus className="h-4 w-4" />
              {saving ? 'Création...' : 'Créer l’utilisateur'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 shadow-card overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton h-14 w-full" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="table-header">
                  <tr>
                    <th className="px-6 py-3.5">Utilisateur</th>
                    <th className="px-6 py-3.5">Email</th>
                    <th className="px-6 py-3.5">Rôle</th>
                    <th className="px-6 py-3.5">Statut</th>
                    <th className="px-6 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="table-row">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900">{u.fullName}</div>
                        <div className="font-mono text-xs text-slate-400">@{u.username}</div>
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600">{u.email}</td>
                      <td className="px-6 py-4">
                        <span className={`badge ${ROLE_BADGE_CLASSES[u.role] || 'badge-archived'}`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`badge ${u.active ? 'badge-active' : 'badge-pneumonia'}`}>
                          {u.active ? 'Actif' : 'Désactivé'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleActive(u)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            u.active
                              ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {u.active ? (
                            <>
                              <UserX className="h-3.5 w-3.5" /> Désactiver
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" /> Réactiver
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
