import { useState } from 'react';
import {
  Activity,
  Calendar,
  FileBarChart2,
  HeartPulse,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRoleLabel } from '../utils/clinicalLabels';

const ROUTE_TITLES = {
  '/': 'Tableau de bord clinique',
  '/patient-portal': 'Mon Espace Santé Patient',
  '/patient-profile': 'Informations personnelles',
  '/patients': 'Dossiers Patients',
  '/results': 'Historique des examens',
  '/users': 'Gestion des comptes',
};

function getInitials(user) {
  const source = user?.fullName || user?.username || 'MV';
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function Layout() {
  const { user, isAdmin, isPatient, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const clinicalNav = isPatient
    ? [
        { to: '/patient-portal', label: 'Mon Espace Santé', icon: HeartPulse, end: true },
        { to: '/patient-profile', label: 'Informations personnelles', icon: User },
      ]
    : [
        { to: '/', label: 'Tableau de bord', icon: Activity, end: true },
        { to: '/patients', label: 'Patients', icon: Users },
        { to: '/results', label: 'Historique des examens', icon: FileBarChart2 },
      ];

  const adminNav = !isPatient && isAdmin ? [{ to: '/users', label: 'Utilisateurs', icon: ShieldCheck }] : [];

  const currentTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/patients/')
      ? 'Fiche Patient'
      : location.pathname.startsWith('/exams/')
      ? 'Examen Thoracique'
      : location.pathname.startsWith('/results/')
      ? 'Compte-rendu d’examen'
      : 'MedVision X-RAG');

  const todayLabel = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date());

  const renderNavLink = ({ to, label, icon: Icon, end }) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      onClick={() => setMobileOpen(false)}
      className={({ isActive }) =>
        `nav-item ${isActive ? 'nav-item-active' : 'nav-item-inactive'}`
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="truncate">{label}</span>
    </NavLink>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-sidebar-gradient text-white">
      <div>
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-medical-400 via-medical-500 to-brand-600 shadow-lg shadow-black/30 ring-1 ring-white/20">
              <HeartPulse className="h-5 w-5 text-white" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0b1628]" />
            </div>
            <div>
              <div className="font-bold tracking-tight text-white text-base leading-tight">
                MedVision <span className="text-medical-300 font-semibold">X-RAG</span>
              </div>
              <div className="text-[11px] font-medium text-slate-300/70 tracking-wide">
                Imagerie &amp; Aide Clinique
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="md:hidden rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Fermer le menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-5 pb-2">
          <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400/80">
            {isPatient ? 'Espace personnel' : 'Clinique'}
          </p>
        </div>

        <nav className="px-3 space-y-1">{clinicalNav.map(renderNavLink)}</nav>

        {adminNav.length > 0 && (
          <>
            <div className="px-4 pt-6 pb-2">
              <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400/80">
                Administration
              </p>
            </div>
            <nav className="px-3 space-y-1">{adminNav.map(renderNavLink)}</nav>
          </>
        )}
      </div>

      <div className="p-4 border-t border-white/10 space-y-3 bg-black/20">
        <div className="rounded-xl bg-white/[0.06] p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-medical-400 to-brand-500 text-xs font-bold text-white shadow-sm">
              {getInitials(user)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white truncate">
                {user?.fullName || user?.username}
              </div>
              <div className="text-xs text-slate-300/70 truncate">@{user?.username}</div>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-medical-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-medical-200 ring-1 ring-inset ring-medical-400/30">
              {getRoleLabel(user?.role)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              En ligne
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/[0.08] px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-rose-500/20 hover:text-rose-200 ring-1 ring-inset ring-white/10 transition-all duration-200"
        >
          <LogOut className="h-4 w-4" />
          Déconnexion
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f7fa] flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:block w-64 lg:w-72 shrink-0 shadow-sidebar sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10 animate-slide-right">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="md:hidden rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
                aria-label="Ouvrir le menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {isPatient ? 'Espace patient' : 'Espace médical'}
                </div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-tight truncate">
                  {currentTitle}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-slate-100/90 px-3 py-1.5 text-xs font-medium text-slate-600 capitalize">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {todayLabel}
              </span>
              {!isPatient && location.pathname !== '/patients' && (
                <Link
                  to="/patients"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-medical-50 px-3 py-1.5 text-xs font-semibold text-medical-700 ring-1 ring-inset ring-medical-200/80 hover:bg-medical-100 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Patients
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto page-enter">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
