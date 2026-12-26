import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, History, RotateCcw, Download, Sparkles, Info } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { PageLoader } from '../components/Skeletons';
import { fileAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatBytes, formatDate } from '../utils/format';

export default function FileVersionHistoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { setUsage } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState(null);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fileAPI.versions(id);
      setData(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not load version history.'));
      navigate('/files');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const handleRestore = async (ver) => {
    setRestoringId(ver.id);
    try {
      const { data: res } = await fileAPI.restoreVersion(id, ver.id);
      if (res.usage) setUsage(res.usage);
      toast.success(res.message || `Restored v${ver.versionNumber}.`);
      loadVersions();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Restore failed.'));
    } finally {
      setRestoringId(null);
    }
  };

  const handleDownload = async (ver) => {
    try {
      const res = await fileAPI.downloadBlob(id, { version: ver.versionNumber });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Download failed.'));
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <PageLoader label="Loading version timeline..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <Link
        to={`/files/${id}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {data?.fileName}
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <History className="h-6 w-6 text-blue-600" />
            Version History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {data?.fileName} • Current version: <span className="font-mono font-semibold">v{data?.currentVersionNumber}</span>
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-blue-200/70 bg-blue-50/60 p-4 text-xs text-blue-800">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p>
          CampusDrive retains only the <strong>latest {data?.maxRetainedVersions || 3} versions</strong> per file.
          When a 4th version is uploaded (or restored), the oldest version is automatically evicted from
          MongoDB and Supabase Storage. Every retained unique blob counts toward your 15 MB quota.
        </p>
      </div>

      <div className="mt-6 space-y-4">
        {(data?.versions || []).map((ver, idx) => (
          <div key={ver.id} className="card relative p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold ${
                    ver.isCurrent
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  v{ver.versionNumber}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {idx === 0 ? 'Latest Version' : `Previous Snapshot`}
                    </h3>
                    {ver.isCurrent && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
                        Active
                      </span>
                    )}
                    {ver.isDeduplicated && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700">
                        <Sparkles className="h-2.5 w-2.5" /> Deduplicated
                      </span>
                    )}
                    {ver.restoredFromVersion && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                        Restored from v{ver.restoredFromVersion}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Uploaded by <span className="font-medium text-slate-700">{ver.uploadedByName}</span> on{' '}
                    {formatDate(ver.createdAt)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-400">
                    Size: {formatBytes(ver.sizeBytes)} • SHA-256: {ver.contentHash?.slice(0, 20)}…
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownload(ver)}
                  className="btn-secondary px-3 py-2 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
                {!ver.isCurrent && (
                  <button
                    onClick={() => handleRestore(ver)}
                    disabled={restoringId === ver.id}
                    className="btn-primary px-3 py-2 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {restoringId === ver.id ? 'Restoring...' : 'Restore This Version'}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </DashboardLayout>
  );
}
