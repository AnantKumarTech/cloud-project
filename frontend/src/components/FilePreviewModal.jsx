import { useEffect, useState } from 'react';
import { X, Download, Loader2, AlertCircle } from 'lucide-react';
import { fileAPI, getErrorMessage } from '../services/api';

export default function FilePreviewModal({ open, file, version, onClose }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !file) return;
    let revokedUrl = null;
    setLoading(true);
    setError(null);
    setBlobUrl(null);

    fileAPI
      .downloadBlob(file.id, { version, inline: true })
      .then((res) => {
        const url = URL.createObjectURL(res.data);
        revokedUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        setError(getErrorMessage(err, 'Could not load preview.'));
      })
      .finally(() => setLoading(false));

    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [open, file, version]);

  if (!open || !file) return null;

  const isPdf = file.extension === 'pdf';

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = file.originalName;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">{file.originalName}</h3>
            <p className="text-xs text-slate-500">
              In-browser preview • Version v{version || file.currentVersionNumber}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {blobUrl && (
              <button onClick={handleDownload} className="btn-secondary py-1.5 text-xs">
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-100 p-4">
          {loading && (
            <div className="flex flex-col items-center gap-2 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
              <p className="text-sm font-medium">Loading secure preview...</p>
            </div>
          )}
          {error && (
            <div className="flex flex-col items-center gap-2 text-rose-600">
              <AlertCircle className="h-8 w-8" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}
          {!loading && !error && blobUrl && (
            isPdf ? (
              <iframe
                src={blobUrl}
                title={file.originalName}
                className="h-full w-full rounded-lg bg-white shadow-sm"
              />
            ) : (
              <img
                src={blobUrl}
                alt={file.originalName}
                className="max-h-full max-w-full rounded-lg object-contain shadow-sm"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
