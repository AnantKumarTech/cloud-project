import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authAPI, configAPI, tenantAPI, TOKEN_KEY } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [activeTenant, setActiveTenant] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [usage, setUsage] = useState(null);
  const [systemConfig, setSystemConfig] = useState({
    maxTenantStorageMB: 15,
    maxTenantStorageBytes: 15 * 1024 * 1024,
    shareLinkExpiryMinutes: 10,
    maxRetainedVersions: 3,
    allowedExtensions: ['pdf', 'png', 'jpg', 'jpeg', 'docx'],
    deduplicationEnabled: true,
  });
  const [loading, setLoading] = useState(true);

  const applyPayload = useCallback((data) => {
    setUser(data.user || null);
    setActiveTenant(data.activeTenant || null);
    setWorkspaces(data.workspaces || []);
    setUsage(data.usage || null);
  }, []);

  const refreshAuth = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      applyPayload({});
      setLoading(false);
      return null;
    }
    try {
      const { data } = await authAPI.me();
      applyPayload(data);
      return data;
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      applyPayload({});
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyPayload]);

  const refreshUsage = useCallback(async () => {
    if (!activeTenant?.id) return null;
    try {
      const { data } = await tenantAPI.usage(activeTenant.id);
      setUsage(data);
      return data;
    } catch {
      return null;
    }
  }, [activeTenant?.id]);

  useEffect(() => {
    configAPI
      .get()
      .then(({ data }) => setSystemConfig(data))
      .catch(() => {});
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    const onExpired = () => {
      applyPayload({});
    };
    window.addEventListener('campusdrive:auth-expired', onExpired);
    return () => window.removeEventListener('campusdrive:auth-expired', onExpired);
  }, [applyPayload]);

  const login = async (credentials) => {
    const { data } = await authAPI.login(credentials);
    localStorage.setItem(TOKEN_KEY, data.token);
    applyPayload(data);
    return data;
  };

  const register = async (details) => {
    const { data } = await authAPI.register(details);
    localStorage.setItem(TOKEN_KEY, data.token);
    applyPayload(data);
    return data;
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch {
      // Clear local session even if server unreachable
    }
    localStorage.removeItem(TOKEN_KEY);
    applyPayload({});
  };

  const switchWorkspace = async (tenantId) => {
    await tenantAPI.switchTenant(tenantId);
    return refreshAuth();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        activeTenant,
        workspaces,
        usage,
        setUsage,
        systemConfig,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshAuth,
        refreshUsage,
        switchWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
