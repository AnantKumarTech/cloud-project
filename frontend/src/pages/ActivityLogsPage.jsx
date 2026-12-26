import { useCallback, useEffect, useState } from 'react';
import { Activity, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { TableRowSkeleton } from '../components/Skeletons';
import EmptyState from '../components/EmptyState';
import { activityAPI, getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ACTION_META, formatDate } from '../utils/format';

export default function ActivityLogsPage() {
  const toast = useToast();
  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [actionFilter, setActionFilter] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await activityAPI.list({
        page,
        limit: 20,
        action: actionFilter || undefined,
        q: query.trim() || undefined,
      });
      setActivities(data.activities || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load activity logs.'));
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, query, toast]);

  useEffect(() => {
    const t = setTimeout(loadLogs, 200);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <DashboardLayout>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Activity Logs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Complete tenant-scoped audit trail of uploads, downloads, shares, restores, and deletions.
        </p>
      </div>

      {/* Filters */}
      <div className="card mt-6 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by file name, member, or details..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="input-field pl-9"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="input-field w-full sm:w-44"
            aria-label="Filter by activity type"
          >
            <option value="">All activities</option>
            <option value="upload">Uploads</option>
            <option value="download">Downloads</option>
            <option value="share">Shares</option>
            <option value="restore">Restores</option>
            <option value="delete">Deletions</option>
          </select>
        </div>
      </div>

      <div className="card mt-5 overflow-hidden">
        {loading ? (
          <TableRowSkeleton rows={6} />
        ) : activities.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Activity}
              title="No activity recorded"
              description="Actions performed by members of this workspace will appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Action</th>
                  <th className="px-4 py-3.5">File</th>
                  <th className="px-4 py-3.5">User</th>
                  <th className="px-4 py-3.5">Details</th>
                  <th className="px-5 py-3.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activities.map((a) => {
                  const meta = ACTION_META[a.action] || ACTION_META.upload;
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${meta.bg} ${meta.color} ${meta.border}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3.5 font-medium text-slate-900">
                        {a.fileName}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">{a.userName}</td>
                      <td className="max-w-[280px] px-4 py-3.5 text-xs text-slate-500">
                        {a.details || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs text-slate-500">
                        {formatDate(a.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3.5 text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="btn-secondary px-2.5 py-1.5 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page >= pagination.totalPages}
                className="btn-secondary px-2.5 py-1.5 text-xs"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
