import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';

import LandingPage from './pages/LandingPage';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import CreateTenantPage from './pages/CreateTenantPage';
import JoinTenantPage from './pages/JoinTenantPage';
import DashboardPage from './pages/DashboardPage';
import FileExplorerPage from './pages/FileExplorerPage';
import UploadPage from './pages/UploadPage';
import FileDetailsPage from './pages/FileDetailsPage';
import FileVersionHistoryPage from './pages/FileVersionHistoryPage';
import SharedFilePage from './pages/SharedFilePage';
import StorageUsagePage from './pages/StorageUsagePage';
import ActivityLogsPage from './pages/ActivityLogsPage';
import MembersPage from './pages/MembersPage';
import SettingsPage from './pages/SettingsPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/s/:token" element={<SharedFilePage />} />

            {/* Authenticated onboarding routes */}
            <Route
              path="/create-tenant"
              element={
                <ProtectedRoute requireTenant={false}>
                  <CreateTenantPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/join-tenant"
              element={
                <ProtectedRoute requireTenant={false}>
                  <JoinTenantPage />
                </ProtectedRoute>
              }
            />

            {/* Protected workspace routes */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/files"
              element={
                <ProtectedRoute>
                  <FileExplorerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/upload"
              element={
                <ProtectedRoute>
                  <UploadPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/files/:id"
              element={
                <ProtectedRoute>
                  <FileDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/files/:id/versions"
              element={
                <ProtectedRoute>
                  <FileVersionHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/storage"
              element={
                <ProtectedRoute>
                  <StorageUsagePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/activity"
              element={
                <ProtectedRoute>
                  <ActivityLogsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/members"
              element={
                <ProtectedRoute>
                  <MembersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
