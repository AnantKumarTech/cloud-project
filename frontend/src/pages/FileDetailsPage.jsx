import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Share2,
  Trash2,
  Eye,
  History,
  RotateCcw,
  Sparkles,
  Hash,
  User,
  Calendar,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import FileIconBadge from '../components/FileIconBadge';
import ShareModal from '../components/ShareModal';
import FilePreviewModal from '../components/FilePreviewModal';
import ConfirmModal from '../components/ConfirmModal';
import { PageLoader } from '../components/Skeletons';
import { fileAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatBytes, formatDate } from '../utils/format';

export default function FileDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { activeTenant, user, setUsage } = useAuth();
  const toast = useToast();

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [restoringId, setRestoringId] = useState(null);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await fileAPI.details(id);
      setDetails(data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'File not found.'));
      navigate('/files');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleDownload = async (versionNumber) => {
    const file = details?.file;
    if (!file) return;
    try {
      const res = await fileAPI.downloadBlob(file.id, { version: versionNumber });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success(`Downloaded v${versionNumber || file.currentVersionNumber}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Download failed.'));
    }
  };

  const handleRestore = async (ver) => {
    setRestoringId(ver.id);
    try {
      const { data } = await fileAPI.restoreVersion(id, ver.id);
      if (data.usage) setUsage(data.usage);
      toast.success(data.message || `Restored v${ver.versionNumber}.`);
      loadDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Restore failed.'));
    } finally {
      setRestoringId(null);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const { data } = await fileAPI.remove(id);
      if (data.usage) setUsage(data.usage);
      toast.success(data.message || 'File deleted.');
      navigate('/files');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Delete failed.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <PageLoader label="Loading file details..." />
      </DashboardLayout>
    );
  }

  const file = details?.file;
  const versions = details?.versions || [];
  const canDelete =
    activeTenant?.role === 'owner' || String(file?.uploadedBy) === String(user?.id);

  return (
    <DashboardLayout onFileUploaded={loadDetails}>
      <Link
        to="/files"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to File Explorer
      </Link>

      {/* Main Header Card */}
      <div className="card mt-4 p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <FileIconBadge extension={file.extension} size="lg" />
            <div className="min-w-0">
              <h1 className="break-words text-xl font-bold text-slate-900 sm:text-2xl">
                {file.originalName}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5" /> {file.uploadedByName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {formatDate(file.lastUploadedAt)}
                </span>
                <span className="font-mono font-medium text-slate-700">
                  {formatBytes(file.sizeBytes)}
                </span>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-mono font-semibold text-blue-700">
                  v{file.currentVersionNumber}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {file.canPreview && (
              <button
                onClick={() => setPreviewVersion(file.currentVersionNumber)}
                className="btn-secondary py-2 text-xs sm:text-sm"
              >
                <Eye className="h-4 w-4" />
                Preview
              </button>
            )}
            <button onClick={() => handleDownload()} className="btn-primary py-2 text-xs sm:text-sm">
              <Download className="h-4 w-4" />
              Download
            </button>
            <button onClick={() => setShareOpen(true)} className="btn-secondary py-2 text-xs sm:text-sm">
              <Share2 className="h-4 w-4" />
              Share
            </button>
            {canDelete && (
              <button
                onClick={() => setDeleteOpen(true)}
                className="btn-danger py-2 text-xs sm:text-sm"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
          </div>
        </div>

        {/* Technical Metadata */}
        <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">MIME Type</p>
            <p className="mt-1 truncate font-mono text-xs text-slate-800">{file.mimeType}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              SHA-256 Digest
            </p>
            <p className="mt-1 flex items-center gap-1 font-mono text-xs text-slate-800" title={file.contentHash}>
              <Hash className="h-3 w-3 shrink-0 text-slate-400" />
              {file.contentHash?.slice(0, 16)}…
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Retained Versions
            </p>
            <p className="mt-1 font-mono text-xs font-semibold text-slate-800">
              {versions.length} / {details?.maxRetainedVersions || 3} max
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Active Share Links
            </p>
            <p className="mt-1 font-mono text-xs font-semibold text-slate-800">
              {details?.activeShares ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Embedded Version History */}
      <div className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Version History (Latest {details?.maxRetainedVersions || 3} Retained)
            </h2>
          </div>
          <Link
            to={`/files/${file.id}/versions`}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            Full History View →
          </Link>
        </div>

        <div className="divide-y divide-slate-100">
          {versions.map((ver) => (
            <div
              key={ver.id}
              className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    v{ver.versionNumber}
                  </span>
                  {ver.isCurrent && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 ring-1 ring-emerald-200/70">
                      Current
                    </span>
                  )}
                  {ver.isDeduplicated && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 ring-1 ring-cyan-200/70">
                      <Sparkles className="h-2.5 w-2.5" />
                      Deduplicated
                    </span>
                  )}
                  {ver.restoredFromVersion && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                      Restored from v{ver.restoredFromVersion}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {formatBytes(ver.sizeBytes)} • Uploaded by {ver.uploadedByName} •{' '}
                  {formatDate(ver.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {file.canPreview && (
                  <button
                    onClick={() => setPreviewVersion(ver.versionNumber)}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </button>
                )}
                <button
                  onClick={() => handleDownload(ver.versionNumber)}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
                {!ver.isCurrent && (
                  <button
                    onClick={() => handleRestore(ver)}
                    disabled={restoringId === ver.id}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {restoringId === ver.id ? 'Restoring...' : 'Restore'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <ShareModal open={shareOpen} file={file} onClose={() => setShareOpen(false)} />
      <FilePreviewModal
        open={previewVersion !== null}
        file={file}
        version={previewVersion}
        onClose={() => setPreviewVersion(null)}
      />
      <ConfirmModal
        open={deleteOpen}
        title="Delete file permanently?"
        description={`"${file.originalName}" and all ${versions.length} retained version(s) will be removed immediately from MongoDB and Supabase Cloud Storage.`}
        confirmLabel="Delete File"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteOpen(false)}
      />
    </DashboardLayout>
  );
}
