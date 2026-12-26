export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const k = 1024;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[i]}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const diffSec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function formatCountdown(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getFileTypeMeta(extension = '') {
  const ext = String(extension).toLowerCase();
  switch (ext) {
    case 'pdf':
      return {
        label: 'PDF',
        color: 'text-rose-700',
        bg: 'bg-rose-50',
        border: 'border-rose-200/80',
        chartColor: '#e11d48',
      };
    case 'png':
      return {
        label: 'PNG',
        color: 'text-emerald-700',
        bg: 'bg-emerald-50',
        border: 'border-emerald-200/80',
        chartColor: '#059669',
      };
    case 'jpg':
    case 'jpeg':
      return {
        label: ext.toUpperCase(),
        color: 'text-amber-700',
        bg: 'bg-amber-50',
        border: 'border-amber-200/80',
        chartColor: '#d97706',
      };
    case 'docx':
      return {
        label: 'DOCX',
        color: 'text-blue-700',
        bg: 'bg-blue-50',
        border: 'border-blue-200/80',
        chartColor: '#2563eb',
      };
    default:
      return {
        label: ext ? ext.toUpperCase() : 'FILE',
        color: 'text-slate-700',
        bg: 'bg-slate-100',
        border: 'border-slate-200',
        chartColor: '#64748b',
      };
  }
}

export const ACTION_META = {
  upload: { label: 'Upload', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200/80' },
  download: { label: 'Download', color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200/80' },
  share: { label: 'Shared', color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200/80' },
  restore: { label: 'Restored', color: 'text-cyan-700', bg: 'bg-cyan-50', border: 'border-cyan-200/80' },
  delete: { label: 'Deleted', color: 'text-rose-700', bg: 'bg-rose-50', border: 'border-rose-200/80' },
};

export const ALLOWED_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'docx'];
export const MAX_STORAGE_BYTES = 15 * 1024 * 1024;
