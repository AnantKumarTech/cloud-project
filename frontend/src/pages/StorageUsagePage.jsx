import { useCallback, useEffect, useState } from 'react';
import { HardDrive, Sparkles, Files, Layers, RefreshCw } from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import DashboardLayout from '../layouts/DashboardLayout';
import { CardSkeleton } from '../components/Skeletons';
import { tenantAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getFileTypeMeta } from '../utils/format';

export default function StorageUsagePage() {
  const { activeTenant, setUsage } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUsage = useCallback(async () => {
    if (!activeTenant?.id) return;
    setLoading(true);
    try {
      const res = await tenantAPI.usage(activeTenant.id);
      setData(res.data);
      setUsage(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load storage usage.'));
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, setUsage, toast]);

  useEffect(() => {
    loadUsage();
  }, [loadUsage]);

  const pct = data?.usagePercentage || 0;
  const barColor = pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-blue-600';

  const historyChart = (data?.history || []).map((pt) => ({
    time: new Date(pt.recordedAt).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
    usedMB: pt.usedMB,
    logicalMB: pt.logicalMB,
  }));

  const typeChart = (data?.typeBreakdown || []).map((t) => ({
    name: t.extension.toUpperCase(),
    sizeKB: Number((t.sizeBytes / 1024).toFixed(2)),
    count: t.count,
    color: getFileTypeMeta(t.extension).chartColor,
  }));

  return (
    <DashboardLayout onFileUploaded={loadUsage}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Storage Usage</h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time quota metrics and SHA-256 deduplication analytics for {activeTenant?.name}.
          </p>
        </div>
        <button onClick={loadUsage} disabled={loading} className="btn-secondary py-2 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Stats
        </button>
      </div>

      {/* Main Quota Card */}
      <div className="card mt-6 p-6">
        {loading ? (
          <CardSkeleton className="h-32" />
        ) : (
          <>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Total Workspace Quota
                </p>
                <p className="mt-1 font-mono text-3xl font-bold text-slate-900">
                  {data?.usedFormatted} <span className="text-lg font-medium text-slate-400">/ {data?.maxAllowedFormatted}</span>
                </p>
              </div>
              <span
                className={`inline-flex w-fit items-center rounded-full px-3 py-1 font-mono text-sm font-bold ${
                  pct >= 90
                    ? 'bg-rose-50 text-rose-700'
                    : pct >= 75
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                {pct}% used
              </span>
            </div>

            <div className="mt-5 h-3.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <HardDrive className="h-3.5 w-3.5 text-blue-600" /> Remaining
                </div>
                <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
                  {data?.remainingFormatted}
                </p>
                <p className="font-mono text-[11px] text-slate-400">
                  {(data?.remainingBytes || 0).toLocaleString()} bytes
                </p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Files className="h-3.5 w-3.5 text-slate-600" /> Uploaded Files
                </div>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {data?.fileCount ?? 0}
                </p>
                <p className="text-[11px] text-slate-400">unique filenames</p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Layers className="h-3.5 w-3.5 text-amber-600" /> Retained Versions
                </div>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {data?.totalVersions ?? 0}
                </p>
                <p className="text-[11px] text-slate-400">
                  {data?.uniqueBlobCount ?? 0} unique cloud blobs
                </p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" /> Saved by Dedup
                </div>
                <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
                  {data?.savedFormatted}
                </p>
                <p className="text-[11px] text-slate-400">
                  Logical total: {data?.logicalFormatted}
                </p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Charts Row */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">Storage Growth Over Time</h2>
          <p className="text-xs text-slate-500">
            Physical bytes stored vs. logical bytes across all retained versions
          </p>
          <div className="mt-4 h-64 w-full">
            {historyChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyChart} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="storageGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="time" hide />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" MB" />
                  <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="usedMB"
                    name="Physical Used (MB)"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="url(#storageGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="logicalMB"
                    name="Logical Size (MB)"
                    stroke="#059669"
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-400">
                No snapshots yet. Upload a file to see growth trends.
              </div>
            )}
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">Usage by File Type (KB)</h2>
          <p className="text-xs text-slate-500">Breakdown across PDF, PNG, JPG, JPEG, and DOCX</p>
          <div className="mt-4 h-64 w-full">
            {typeChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={typeChart} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" KB" />
                  <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                  <Bar dataKey="sizeKB" name="Total Size (KB)" radius={[6, 6, 0, 0]}>
                    {typeChart.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-400">
                Upload files to see format distribution.
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
