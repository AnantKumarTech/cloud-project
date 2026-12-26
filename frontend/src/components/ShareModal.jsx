import { useEffect, useState } from 'react';
import { Link2, Copy, Check, Clock, X, ExternalLink, Loader2 } from 'lucide-react';
import { fileAPI, getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCountdown } from '../utils/format';

export default function ShareModal({ open, file, onClose }) {
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [shareData, setShareData] = useState(null);
  const [existingShares, setExistingShares] = useState([]);
  const [copied, setCopied] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!open || !file) return;
    setShareData(null);
    setCopied(false);
    fileAPI
      .listShares(file.id)
      .then(({ data }) => setExistingShares(data.shares || []))
      .catch(() => setExistingShares([]));
  }, [open, file]);

  useEffect(() => {
    if (!shareData?.expiresAt) return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(shareData.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [shareData]);

  if (!open || !file) return null;

  const handleGenerate = async () => {
    setCreating(true);
    try {
      const { data } = await fileAPI.createShare(file.id);
      setShareData(data);
      setExistingShares((prev) => [
        {
          id: data.token,
          token: data.token,
          shareUrl: data.shareUrl,
          versionNumber: data.versionNumber,
          downloadCount: 0,
          expiresAt: data.expiresAt,
          isExpired: false,
        },
        ...prev,
      ]);
      toast.success('10-minute share link generated!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not generate share link.'));
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Share link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy link.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div className="card w-full max-w-lg p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
              <Link2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">Share File</h2>
              <p className="truncate text-xs text-slate-500">{file.originalName} • v{file.currentVersionNumber}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-4 py-3 text-xs text-amber-800">
            <div className="flex items-center gap-2 font-medium">
              <Clock className="h-4 w-4 shrink-0" />
              Every link uses a 256-bit random token and expires automatically in exactly 10 minutes.
            </div>
          </div>

          {!shareData ? (
            <button onClick={handleGenerate} disabled={creating} className="btn-primary w-full">
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              {creating ? 'Generating Secure Link...' : 'Generate 10-Minute Share Link'}
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Active Share Link
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    remainingSec > 0
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  {remainingSec > 0 ? `${formatCountdown(remainingSec)} left` : 'Expired'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={shareData.shareUrl}
                  className="input-field font-mono text-xs"
                />
                <button
                  onClick={() => handleCopy(shareData.shareUrl)}
                  className="btn-primary shrink-0 px-3"
                  title="Copy link"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
              <div className="flex items-center justify-between text-xs">
                <a
                  href={`/s/${shareData.token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
                >
                  Open public link <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  onClick={handleGenerate}
                  disabled={creating}
                  className="font-medium text-slate-600 hover:text-slate-900"
                >
                  Generate another
                </button>
              </div>
            </div>
          )}

          {existingShares.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Recent Links
              </p>
              <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                {existingShares.slice(0, 5).map((link) => {
                  const expired = link.isExpired || new Date(link.expiresAt).getTime() <= Date.now();
                  return (
                    <div key={link.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono text-slate-700">…{link.token.slice(-8)}</span>
                        <span className="ml-2 text-slate-400">v{link.versionNumber}</span>
                        <span className="ml-2 text-slate-400">{link.downloadCount} dl</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            expired
                              ? 'bg-slate-100 text-slate-500'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {expired ? 'Expired' : 'Active'}
                        </span>
                        {!expired && (
                          <button
                            onClick={() => handleCopy(link.shareUrl)}
                            className="text-blue-600 hover:text-blue-700"
                            title="Copy link"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
