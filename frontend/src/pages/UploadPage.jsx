import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Sparkles, History } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { UploadForm } from '../components/UploadModal';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../utils/format';

export default function UploadPage() {
  const { usage, systemConfig, refreshUsage } = useAuth();
  const navigate = useNavigate();

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Upload Files</h1>
        <p className="mt-1 text-sm text-slate-500">
          Store documents and images privately inside your workspace&apos;s cloud bucket.
        </p>

        {/* Quota Bar Card */}
        <div className="card mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-slate-900">Workspace Storage Quota</span>
            <span className="font-mono text-xs text-slate-600">
              {formatBytes(usage?.usedBytes || 0)} used •{' '}
              <span className="font-semibold text-emerald-700">
                {formatBytes(usage?.remainingBytes ?? systemConfig.maxTenantStorageBytes)} available
              </span>{' '}
              / {usage?.maxAllowedFormatted || `${systemConfig.maxTenantStorageMB} MB`}
            </span>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                (usage?.usagePercentage || 0) >= 90
                  ? 'bg-rose-500'
                  : (usage?.usagePercentage || 0) >= 75
                  ? 'bg-amber-500'
                  : 'bg-blue-600'
              }`}
              style={{ width: `${Math.min(100, usage?.usagePercentage || 0)}%` }}
            />
          </div>
        </div>

        {/* Upload Dropzone */}
        <div className="card mt-5 p-6">
          <UploadForm
            onSuccess={(data) => {
              refreshUsage();
              if (data?.file?.id) navigate(`/files/${data.file.id}`);
            }}
          />
        </div>

        {/* Policy Reminders */}
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="card p-4">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            <h3 className="mt-2 text-xs font-semibold text-slate-900">Format Verification</h3>
            <p className="mt-1 text-xs text-slate-500">
              Checks extension, MIME type, and file header magic bytes to reject spoofed files.
            </p>
          </div>
          <div className="card p-4">
            <History className="h-5 w-5 text-amber-600" />
            <h3 className="mt-2 text-xs font-semibold text-slate-900">3-Version Retention</h3>
            <p className="mt-1 text-xs text-slate-500">
              Uploading an existing filename creates a new version and auto-deletes the oldest beyond 3.
            </p>
          </div>
          <div className="card p-4">
            <Sparkles className="h-5 w-5 text-emerald-600" />
            <h3 className="mt-2 text-xs font-semibold text-slate-900">SHA-256 Deduplication</h3>
            <p className="mt-1 text-xs text-slate-500">
              Identical content within your workspace is stored once and counted once toward quota.
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
