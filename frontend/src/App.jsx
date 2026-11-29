import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { DashboardPage } from './pages/DashboardPage';
import { ExamDetailPage } from './pages/ExamDetailPage';
import { LoginPage } from './pages/LoginPage';
import { PatientDetailPage } from './pages/PatientDetailPage';
import { PatientPortalPage } from './pages/PatientPortalPage';
import { PatientsPage } from './pages/PatientsPage';
import { ResultDetailPage } from './pages/ResultDetailPage';
import { ResultsPage } from './pages/ResultsPage';
import { UsersPage } from './pages/UsersPage';
import { XaiRagLabPage } from './pages/XaiRagLabPage';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route element={<ProtectedRoute patientOnly />}>
                  <Route path="/patient-portal" element={<PatientPortalPage />} />
                </Route>

                <Route element={<ProtectedRoute staffOnly />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/patients" element={<PatientsPage />} />
                  <Route path="/patients/:id" element={<PatientDetailPage />} />
                  <Route path="/exams/:id" element={<ExamDetailPage />} />
                  <Route path="/results" element={<ResultsPage />} />
                  <Route path="/xai-rag" element={<XaiRagLabPage />} />
                  <Route path="/architecture" element={<ArchitecturePage />} />
                </Route>

                <Route path="/results/:id" element={<ResultDetailPage />} />

                <Route element={<ProtectedRoute adminOnly />}>
                  <Route path="/users" element={<UsersPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
