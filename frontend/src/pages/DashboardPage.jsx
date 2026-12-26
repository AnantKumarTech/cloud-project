import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Files,
  HardDrive,
  Database,
  Sparkles,
  UploadCloud,
  ArrowRight,
  Clock,
  FolderOpen,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import DashboardLayout from '../layouts/DashboardLayout';
import FileIconBadge from '../components/FileIconBadge';
import { CardSkeleton, TableRowSkeleton } from '../components/Skeletons';
import EmptyState from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { activityAPI, fileAPI, tenantAPI } from '../services/api';
import { ACTION_META, formatBytes, formatRelativeTime, getFileTypeMeta } from '../utils/format';

export default function DashboardPage() {
  const { user, activeTenant, setUsage } = useAuth();
  const [files, setFiles] = useState([]);
  const [activities, setActivities] = useState([]);
  const [usageData, setUsageData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!activeTenant?.id) return;
    setLoading(true);
    try {
      const [filesRes, actRes, usageRes] = await Promise.all([
        fileAPI.list({ sort: 'date', order: 'desc' }),
        activityAPI.list({ limit: 6 }),
        tenantAPI.usage(activeTenant.id),
      ]);
      setFiles((filesRes.data.files || []).slice(0, 5));
      setActivities(actRes.data.activities || []);
      setUsageData(usageRes.data);
      setUsage(usageRes.data);
    } catch {
      // Errors handled gracefully by empty states
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, setUsage]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const chartData = (usageData?.history || []).map((point) => ({
    label: new Date(point.recordedAt).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
    usedMB: point.usedMB,
    logicalMB: point.logicalMB,
  }));

  return (
    <DashboardLayout onFileUploaded={loadDashboard}>
      {/* Welcome Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.name?.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Overview for <span className="font-semibold text-slate-700">{activeTenant?.name}</span>{' '}
            ({activeTenant?.category} workspace)
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/files" className="btn-secondary py-2 text-xs sm:text-sm">
            <FolderOpen className="h-4 w-4" />
            Browse Files
          </Link>
          <Link to="/upload" className="btn-primary py-2 text-xs sm:text-sm">
            <UploadCloud className="h-4 w-4" />
            Upload File
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        ) : (
          <>
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Files</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Files className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-slate-900">
                {usageData?.fileCount ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {usageData?.totalVersions ?? 0} retained version(s)
              </p>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Storage Used</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <HardDrive className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-slate-900">
                {usageData?.usedFormatted ?? '0 B'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {usageData?.usagePercentage ?? 0}% of {usageData?.maxAllowedFormatted ?? '15 MB'}
              </p>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Remaining</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Database className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-slate-900">
                {usageData?.remainingFormatted ?? '15 MB'}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${Math.min(100, usageData?.usagePercentage ?? 0)}%` }}
                />
              </div>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Dedup Saved</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-50 text-cyan-600">
                  <Sparkles className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-emerald-700">
                {usageData?.savedFormatted ?? '0 B'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {usageData?.deduplicatedVersions ?? 0} deduplicated upload(s)
              </p>
            </div>
          </>
        )}
      </div>

      {/* Charts + File Type Breakdown */}
      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Storage Usage Over Time</h2>
              <p className="text-xs text-slate-500">Physical cloud storage vs. logical size (MB)</p>
            </div>
            <Link to="/storage" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              Full Report →
            </Link>
          </div>
          {chartData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="usedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} hide={chartData.length > 8} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" MB" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="usedMB"
                    name="Physical Used (MB)"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="url(#usedFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="logicalMB"
                    name="Logical Size (MB)"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-60 items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-400">
              Upload your first file to begin tracking storage over time.
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900">File-Type Breakdown</h2>
          <p className="text-xs text-slate-500">Current files by allowed extension</p>
          <div className="mt-5 space-y-3.5">
            {(usageData?.typeBreakdown || []).length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">No files uploaded yet.</p>
            ) : (
              usageData.typeBreakdown.map((item) => {
                const meta = getFileTypeMeta(item.extension);
                const pct = usageData.logicalBytes
                  ? Math.round((item.sizeBytes / Math.max(usageData.usedBytes, item.sizeBytes, 1)) * 100)
                  : 0;
                return (
                  <div key={item.extension} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-semibold ${meta.color}`}>
                        {meta.label} <span className="font-normal text-slate-500">({item.count})</span>
                      </span>
                      <span className="font-mono text-slate-600">{item.sizeFormatted}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(6, pct))}%`,
                          backgroundColor: meta.chartColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Files & Recent Activity */}
      <div className="mt-6 grid gap-5 lg:grid-cols-5">
        <div className="card overflow-hidden lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Files</h2>
            <Link
              to="/files"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {loading ? (
            <TableRowSkeleton rows={4} />
          ) : files.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={FolderOpen}
                title="No files yet"
                description="Upload PDF, PNG, JPG, JPEG, or DOCX files to share securely with your team."
                action={
                  <Link to="/upload" className="btn-primary text-xs">
                    <UploadCloud className="h-4 w-4" />
                    Upload First File
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {files.map((file) => (
                <Link
                  key={file.id}
                  to={`/files/${file.id}`}
                  className="flex items-center gap-3.5 px-5 py-3.5 transition hover:bg-slate-50/80"
                >
                  <FileIconBadge extension={file.extension} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{file.originalName}</p>
                    <p className="text-xs text-slate-500">
                      {file.uploadedByName} • {formatRelativeTime(file.lastUploadedAt)}
                    </p>
                  </div>
                  <span className="hidden rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 sm:inline">
                    v{file.currentVersionNumber}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{formatBytes(file.sizeBytes)}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
            <Link
              to="/activity"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Logs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {loading ? (
            <TableRowSkeleton rows={4} />
          ) : activities.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-slate-400">
              Activity logs will appear here as your team uploads and shares files.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activities.map((a) => {
                const meta = ACTION_META[a.action] || ACTION_META.upload;
                return (
                  <div key={a.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${meta.bg} ${meta.color} ${meta.border}`}
                      >
                        {meta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="h-3 w-3" />
                        {formatRelativeTime(a.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-xs font-medium text-slate-800">{a.fileName}</p>
                    <p className="text-[11px] text-slate-500">by {a.userName}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
