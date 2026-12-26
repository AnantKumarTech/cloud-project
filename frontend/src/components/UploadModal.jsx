import { useRef, useState } from 'react';
import { UploadCloud, X, AlertCircle, CheckCircle2, Sparkles, File as FileIcon } from 'lucide-react';
import { fileAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ALLOWED_EXTENSIONS, formatBytes } from '../utils/format';

export function UploadForm({ onSuccess, onCancel, compact = false }) {
  const { setUsage, systemConfig } = useAuth();
  const toast = useToast();
  const inputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [quotaDetails, setQuotaDetails] = useState(null);

  const allowed = systemConfig?.allowedExtensions || ALLOWED_EXTENSIONS;

  const validateClientFile = (file) => {
    setError(null);
    setQuotaDetails(null);
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!allowed.includes(ext)) {
      setError(
        `Unsupported file type ".${ext || 'unknown'}". Allowed types: ${allowed.map((e) => e.toUpperCase()).join(', ')}.`
      );
      setSelectedFile(null);
      return;
    }
    if (file.size === 0) {
      setError('Empty files (0 bytes) cannot be uploaded.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    validateClientFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setProgress(0);
    setError(null);
    setQuotaDetails(null);

    try {
      const { data } = await fileAPI.upload(selectedFile, (evt) => {
        if (evt.total) {
          setProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      });

      if (data.usage) setUsage(data.usage);

      if (data.evictedVersions?.length) {
        toast.warning(
          `Version v${data.version.versionNumber} saved. Oldest version v${data.evictedVersions.join(', v')} was automatically removed (max ${systemConfig.maxRetainedVersions} retained).`,
          7000
        );
      } else if (data.isDeduplicated) {
        toast.success(`Uploaded! Instant SHA-256 deduplication saved ${formatBytes(selectedFile.size)} of quota.`);
      } else {
        toast.success(data.message || 'File uploaded successfully.');
      }

      setSelectedFile(null);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
      onSuccess?.(data);
    } catch (err) {
      const msg = getErrorMessage(err, 'Upload failed.');
      setError(msg);
      if (err?.response?.data?.code === 'QUOTA_EXCEEDED' && err?.response?.data?.details) {
        setQuotaDetails(err.response.data.details);
      }
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 text-center transition ${
          compact ? 'py-8' : 'py-12'
        } ${
          dragging
            ? 'border-blue-500 bg-blue-50/70'
            : 'border-slate-200 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={allowed.map((e) => `.${e}`).join(',')}
          onChange={(e) => validateClientFile(e.target.files?.[0])}
        />
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-slate-200/80">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold text-slate-900">
          Drop your file here, or <span className="text-blue-600">browse</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Allowed: {allowed.map((e) => e.toUpperCase()).join(', ')} • Max {systemConfig.maxTenantStorageMB} MB tenant quota
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/70">
          <Sparkles className="h-3 w-3" />
          Same filename creates a new version (latest {systemConfig.maxRetainedVersions} kept) • SHA-256 deduplication active
        </div>
      </div>

      {selectedFile && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <FileIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{selectedFile.name}</p>
              <p className="font-mono text-xs text-slate-500">{formatBytes(selectedFile.size)}</p>
            </div>
          </div>
          {!uploading && (
            <button
              onClick={() => {
                setSelectedFile(null);
                setError(null);
                setQuotaDetails(null);
                if (inputRef.current) inputRef.current.value = '';
              }}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Remove selected file"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {uploading && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Uploading to Supabase Cloud Storage...</span>
            <span className="font-mono">{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div className="space-y-2">
              <p className="font-medium">{error}</p>
              {quotaDetails && (
                <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                  <div className="rounded-lg bg-white px-2.5 py-2 ring-1 ring-rose-200/80">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Current Used</p>
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {quotaDetails.currentUsedFormatted}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 ring-1 ring-rose-200/80">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Requested</p>
                    <p className="font-mono text-xs font-semibold text-rose-700">
                      {quotaDetails.requestedFileFormatted}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 ring-1 ring-rose-200/80">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Available</p>
                    <p className="font-mono text-xs font-semibold text-emerald-700">
                      {quotaDetails.availableFormatted}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 ring-1 ring-rose-200/80">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Max Allowed</p>
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {quotaDetails.maxAllowedFormatted}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-1">
        {onCancel && (
          <button onClick={onCancel} disabled={uploading} className="btn-secondary">
            Cancel
          </button>
        )}
        <button
          onClick={handleUpload}
          disabled={!selectedFile || uploading}
          className="btn-primary"
        >
          <CheckCircle2 className="h-4 w-4" />
          {uploading ? 'Uploading...' : 'Upload File'}
        </button>
      </div>
    </div>
  );
}

export default function UploadModal({ open, onClose, onSuccess }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div className="card w-full max-w-xl p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Upload to Workspace</h2>
            <p className="text-xs text-slate-500">
              Files are encrypted in transit and stored privately in cloud object storage.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close upload modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <UploadForm
          compact
          onCancel={onClose}
          onSuccess={(data) => {
            onSuccess?.(data);
            onClose?.();
          }}
        />
      </div>
    </div>
  );
}
