import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Clock, ShieldCheck, AlertTriangle, Eye, Loader2, XCircle } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import FileIconBadge from '../components/FileIconBadge';
import { shareAPI, getErrorMessage } from '../services/api';
import { formatCountdown, formatDate } from '../utils/format';

export default function SharedFilePage() {
  const { token } = useParams();
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null); // { status, message, expiredAt }
  const [remainingSec, setRemainingSec] = useState(0);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErrorState(null);
    shareAPI
      .getMetadata(token)
      .then(({ data }) => {
        setMeta(data);
        setRemainingSec(data.remainingSeconds || 0);
      })
      .catch((err) => {
        setErrorState({
          status: err?.response?.status || 404,
          message: getErrorMessage(err, 'This share link is invalid or has expired.'),
          expiredAt: err?.response?.data?.details?.expiredAt,
        });
      })
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!meta?.expiresAt) return;
    const timer = setInterval(() => {
      const diff = Math.max(0, Math.floor((new Date(meta.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
      if (diff === 0) {
        setErrorState({
          status: 410,
          message: 'This share link has expired. Share links are valid for 10 minutes.',
          expiredAt: meta.expiresAt,
        });
        setMeta(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [meta]);

  const downloadUrl = shareAPI.getDownloadUrl(token, false);
  const previewUrl = shareAPI.getDownloadUrl(token, true);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link to="/">
            <BrandLogo size="sm" showTagline />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Secure Expiring Share
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-12 sm:px-6">
        {loading && (
          <div className="card flex w-full flex-col items-center justify-center gap-3 p-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm font-medium text-slate-600">Validating secure share link...</p>
          </div>
        )}

        {!loading && errorState && (
          <div className="card w-full p-8 text-center shadow-soft sm:p-10">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/80">
              {errorState.status === 410 ? (
                <AlertTriangle className="h-7 w-7" />
              ) : (
                <XCircle className="h-7 w-7" />
              )}
            </div>
            <span className="inline-block rounded-full bg-rose-50 px-3 py-1 font-mono text-xs font-semibold text-rose-700">
              HTTP {errorState.status} {errorState.status === 410 ? 'GONE' : 'NOT FOUND'}
            </span>
            <h1 className="mt-4 text-2xl font-bold text-slate-900">
              {errorState.status === 410 ? 'Share Link Expired' : 'Link Unavailable'}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
              {errorState.message}
            </p>
            {errorState.expiredAt && (
              <p className="mt-3 font-mono text-xs text-slate-400">
                Expired at: {formatDate(errorState.expiredAt)}
              </p>
            )}
            <div className="mt-7 flex justify-center gap-3">
              <Link to="/" className="btn-secondary">
                Back to CampusDrive
              </Link>
              <Link to="/login" className="btn-primary">
                Sign In
              </Link>
            </div>
          </div>
        )}

        {!loading && meta && (
          <div className="card w-full overflow-hidden shadow-soft">
            <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-4 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-600">
                  Shared by <span className="font-semibold text-slate-900">{meta.sharedByName}</span>{' '}
                  from <span className="font-semibold text-slate-900">{meta.workspaceName}</span>
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 font-mono text-xs font-semibold text-amber-800 ring-1 ring-amber-200/80">
                  <Clock className="h-3.5 w-3.5" />
                  Expires in {formatCountdown(remainingSec)}
                </span>
              </div>
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <FileIconBadge extension={meta.extension} size="lg" />
                <div className="min-w-0 flex-1">
                  <h1 className="break-words text-xl font-bold text-slate-900">{meta.fileName}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono uppercase">{meta.extension}</span>
                    <span>•</span>
                    <span className="font-mono">{meta.sizeFormatted}</span>
                    <span>•</span>
                    <span>Version v{meta.versionNumber}</span>
                    <span>•</span>
                    <span>{meta.downloadCount} downloads</span>
                  </div>
                </div>
              </div>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <a href={downloadUrl} className="btn-primary flex-1 py-3">
                  <Download className="h-4 w-4" />
                  Download File
                </a>
                {meta.canPreview && (
                  <button
                    onClick={() => setShowPreview((v) => !v)}
                    className="btn-secondary flex-1 py-3"
                  >
                    <Eye className="h-4 w-4" />
                    {showPreview ? 'Hide Preview' : 'Preview in Browser'}
                  </button>
                )}
              </div>

              {showPreview && meta.canPreview && (
                <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {meta.extension === 'pdf' ? (
                    <iframe
                      src={previewUrl}
                      title={meta.fileName}
                      className="h-[460px] w-full bg-white"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt={meta.fileName}
                      className="mx-auto max-h-[460px] w-auto object-contain"
                    />
                  )}
                </div>
              )}

              <p className="mt-6 text-center text-xs text-slate-400">
                No login required while this link is active. Files are streamed securely without
                exposing permanent storage URLs.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
