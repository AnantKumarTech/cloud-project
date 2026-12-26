import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  UploadCloud,
  Download,
  Share2,
  Trash2,
  History,
  Eye,
  ArrowUpDown,
  FolderOpen,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import FileIconBadge from '../components/FileIconBadge';
import ShareModal from '../components/ShareModal';
import FilePreviewModal from '../components/FilePreviewModal';
import ConfirmModal from '../components/ConfirmModal';
import { TableRowSkeleton } from '../components/Skeletons';
import EmptyState from '../components/EmptyState';
import { fileAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ALLOWED_EXTENSIONS, formatBytes, formatDate } from '../utils/format';

export default function FileExplorerPage() {
  const { activeTenant, user, setUsage } = useAuth();
  const toast = useToast();

  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');

  const [shareFile, setShareFile] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await fileAPI.list({
        q: search.trim() || undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        sort: sortBy,
        order: sortOrder,
      });
      setFiles(data.files || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load files.'));
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, sortBy, sortOrder, toast]);

  useEffect(() => {
    const t = setTimeout(loadFiles, 200);
    return () => clearTimeout(t);
  }, [loadFiles]);

  const handleDownload = async (file) => {
    try {
      const res = await fileAPI.downloadBlob(file.id);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success(`Downloaded "${file.originalName}".`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Download failed.'));
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data } = await fileAPI.remove(deleteTarget.id);
      if (data.usage) setUsage(data.usage);
      toast.success(data.message || 'File deleted.');
      setDeleteTarget(null);
      loadFiles();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Delete failed.'));
    } finally {
      setDeleting(false);
    }
  };

  const canDeleteFile = (file) =>
    activeTenant?.role === 'owner' || String(file.uploadedBy) === String(user?.id);

  return (
    <DashboardLayout onFileUploaded={loadFiles}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">File Explorer</h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, preview, version, share, and manage workspace files.
          </p>
        </div>
        <Link to="/upload" className="btn-primary py-2">
          <UploadCloud className="h-4 w-4" />
          Upload File
        </Link>
      </div>

      {/* Filters Toolbar */}
      <div className="card mt-6 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search files by filename..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field w-auto py-2.5 text-xs font-medium"
              aria-label="Filter by file type"
            >
              <option value="all">All types</option>
              {ALLOWED_EXTENSIONS.map((ext) => (
                <option key={ext} value={ext}>{ext.toUpperCase()}</option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="input-field w-auto py-2.5 text-xs font-medium"
              aria-label="Sort field"
            >
              <option value="date">Sort: Upload Date</option>
              <option value="name">Sort: Filename</option>
              <option value="size">Sort: Size</option>
            </select>

            <button
              onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
              className="btn-secondary py-2.5 text-xs"
              title="Toggle sort direction"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortOrder === 'desc' ? 'Desc' : 'Asc'}
            </button>
          </div>
        </div>
      </div>

      {/* File List */}
      <div className="card mt-5 overflow-hidden">
        {loading ? (
          <TableRowSkeleton rows={6} />
        ) : files.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FolderOpen}
              title={search || typeFilter !== 'all' ? 'No matching files' : 'Workspace is empty'}
              description={
                search || typeFilter !== 'all'
                  ? 'Try adjusting your search query or file type filter.'
                  : 'Upload your first PDF, PNG, JPG, JPEG, or DOCX file to get started.'
              }
              action={
                search || typeFilter !== 'all' ? (
                  <button
                    onClick={() => {
                      setSearch('');
                      setTypeFilter('all');
                    }}
                    className="btn-secondary text-xs"
                  >
                    Clear Filters
                  </button>
                ) : (
                  <Link to="/upload" className="btn-primary text-xs">
                    <UploadCloud className="h-4 w-4" />
                    Upload File
                  </Link>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Name</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Size</th>
                  <th className="px-4 py-3.5">Version</th>
                  <th className="px-4 py-3.5">Updated</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {files.map((file) => (
                  <tr key={file.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <Link to={`/files/${file.id}`} className="flex items-center gap-3 group">
                        <FileIconBadge extension={file.extension} size="sm" />
                        <div className="min-w-0">
                          <p className="max-w-[260px] truncate font-medium text-slate-900 group-hover:text-blue-600">
                            {file.originalName}
                          </p>
                          <p className="text-xs text-slate-400">by {file.uploadedByName}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-600">
                        {file.extension}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                      {formatBytes(file.sizeBytes)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/files/${file.id}/versions`}
                        className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <History className="h-3 w-3" />
                        v{file.currentVersionNumber} ({file.versionCount})
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {formatDate(file.lastUploadedAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        {file.canPreview && (
                          <button
                            onClick={() => setPreviewFile(file)}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                            title="Preview in browser"
                            aria-label="Preview"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDownload(file)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-600"
                          title="Download"
                          aria-label="Download"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setShareFile(file)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-amber-50 hover:text-amber-600"
                          title="Share (10-min expiring link)"
                          aria-label="Share"
                        >
                          <Share2 className="h-4 w-4" />
                        </button>
                        {canDeleteFile(file) && (
                          <button
                            onClick={() => setDeleteTarget(file)}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
                            title="Delete file"
                            aria-label="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ShareModal open={Boolean(shareFile)} file={shareFile} onClose={() => setShareFile(null)} />
      <FilePreviewModal
        open={Boolean(previewFile)}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete file permanently?"
        description={`"${deleteTarget?.originalName}" and all ${deleteTarget?.versionCount || 1} retained version(s) will be deleted from MongoDB and Supabase Cloud Storage immediately. Active share links will stop working.`}
        confirmLabel="Delete Permanently"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
