import { Navigate, Outlet } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ adminOnly = false, staffOnly = false, patientOnly = false }) {
  const { isAuthenticated, isAdmin, isPatient, isStaff, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 text-slate-600">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-medical-500 text-white shadow-glow-brand animate-pulse">
          <Sparkles className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-slate-500">Vérification de session sécurisée...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to={isPatient ? '/patient-portal' : '/'} replace />;
  }

  if (staffOnly && !isStaff) {
    return <Navigate to="/patient-portal" replace />;
  }

  if (patientOnly && !isPatient) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
