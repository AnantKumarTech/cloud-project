import axios from 'axios';

const RAW_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE_URL = RAW_BASE;

export const TOKEN_KEY = 'campusdrive_token';

const api = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    if (status === 401 && ['INVALID_TOKEN', 'TOKEN_REVOKED', 'USER_NOT_FOUND'].includes(code)) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('campusdrive:auth-expired'));
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.error || error?.message || fallback;
}

export const authAPI = {
  register: (data) => api.post('/api/auth/register', data),
  login: (data) => api.post('/api/auth/login', data),
  logout: () => api.post('/api/auth/logout'),
  me: () => api.get('/api/auth/me'),
  updateProfile: (data) => api.patch('/api/auth/profile', data),
  changePassword: (data) => api.patch('/api/auth/password', data),
};

export const configAPI = {
  get: () => api.get('/api/config'),
  health: () => api.get('/health'),
};

export const tenantAPI = {
  create: (data) => api.post('/api/tenants', data),
  join: (inviteCode) => api.post('/api/tenants/join', { inviteCode }),
  switchTenant: (tenantId) => api.post('/api/tenants/switch', { tenantId }),
  current: () => api.get('/api/tenants/current'),
  usage: (tenantId) => api.get(`/api/tenants/${tenantId}/usage`),
  members: () => api.get('/api/tenants/members'),
  regenerateInvite: () => api.post('/api/tenants/invite/regenerate'),
  updateMemberRole: (memberId, role) => api.patch(`/api/tenants/members/${memberId}/role`, { role }),
  removeMember: (memberId) => api.delete(`/api/tenants/members/${memberId}`),
};

export const fileAPI = {
  list: (params) => api.get('/api/files', { params }),
  details: (id) => api.get(`/api/files/${id}`),
  versions: (id) => api.get(`/api/files/${id}/versions`),
  upload: (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/api/files', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },
  downloadBlob: (id, { version, inline = false } = {}) =>
    api.get(`/api/files/${id}/download`, {
      params: { ...(version ? { version } : {}), ...(inline ? { inline: true } : {}) },
      responseType: 'blob',
    }),
  restoreVersion: (fileId, versionId) =>
    api.post(`/api/files/${fileId}/versions/${versionId}/restore`),
  remove: (id) => api.delete(`/api/files/${id}`),
  createShare: (id) => api.post(`/api/files/${id}/share`),
  listShares: (id) => api.get(`/api/files/${id}/shares`),
};

export const shareAPI = {
  getMetadata: (token) => axios.get(`${API_BASE_URL}/api/share/${token}`),
  getDownloadUrl: (token, inline = false) =>
    `${API_BASE_URL}/s/${token}${inline ? '?inline=true' : '?download=1'}`,
};

export const activityAPI = {
  list: (params) => api.get('/api/activities', { params }),
};

export default api;
