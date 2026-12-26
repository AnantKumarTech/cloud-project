import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from './Skeletons';

export default function ProtectedRoute({ children, requireTenant = true }) {
  const { isAuthenticated, activeTenant, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="Checking session..." />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireTenant && !activeTenant) {
    return <Navigate to="/create-tenant" replace />;
  }

  return children;
}
