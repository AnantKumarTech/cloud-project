import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderOpen,
  UploadCloud,
  HardDrive,
  Activity,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
  KeyRound,
  ChevronDown,
  Building2,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import UploadModal from '../components/UploadModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatBytes } from '../utils/format';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/files', label: 'File Explorer', icon: FolderOpen },
  { to: '/upload', label: 'Upload Files', icon: UploadCloud },
  { to: '/storage', label: 'Storage Usage', icon: HardDrive },
  { to: '/activity', label: 'Activity Logs', icon: Activity },
  { to: '/members', label: 'Team Members', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout({ children, onFileUploaded }) {
  const { user, activeTenant, workspaces, usage, logout, switchWorkspace, refreshUsage } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);

  const usedPct = usage?.usagePercentage || 0;
  const barColor =
    usedPct >= 90 ? 'bg-rose-500' : usedPct >= 75 ? 'bg-amber-500' : 'bg-blue-600';

  const handleLogout = async () => {
    await logout();
    toast.info('Signed out safely.');
    navigate('/login');
  };

  const handleSwitchWorkspace = async (tenantId) => {
    setWsOpen(false);
    if (tenantId === activeTenant?.id) return;
    try {
      await switchWorkspace(tenantId);
      toast.success('Switched workspace.');
      navigate('/dashboard');
    } catch {
      toast.error('Failed to switch workspace.');
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
        <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
          <BrandLogo size="sm" showTagline />
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Workspace Switcher */}
      <div className="relative px-3 pt-4">
        <button
          onClick={() => setWsOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2.5 text-left transition hover:bg-slate-100/80"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-700">
              <Building2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {activeTenant?.name || 'Select Workspace'}
              </p>
              <p className="text-[11px] capitalize text-slate-500">
                {activeTenant?.category} • {activeTenant?.role}
              </p>
            </div>
          </div>
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${wsOpen ? 'rotate-180' : ''}`} />
        </button>

        {wsOpen && (
          <div className="absolute left-3 right-3 top-[4.6rem] z-30 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
            <div className="max-h-48 space-y-0.5 overflow-y-auto">
              {workspaces.map((ws) => (
                <button
                  key={ws.tenantId}
                  onClick={() => handleSwitchWorkspace(ws.tenantId)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    String(ws.tenantId) === String(activeTenant?.id)
                      ? 'bg-blue-50 font-semibold text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{ws.name}</span>
                  <span className="ml-2 shrink-0 text-[10px] uppercase text-slate-400">{ws.role}</span>
                </button>
              ))}
            </div>
            <div className="mt-1 border-t border-slate-100 pt-1">
              <Link
                to="/create-tenant"
                onClick={() => { setWsOpen(false); setMobileOpen(false); }}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5 text-blue-600" />
                Create workspace
              </Link>
              <Link
                to="/join-tenant"
                onClick={() => { setWsOpen(false); setMobileOpen(false); }}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                Join with invite code
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Quick Upload CTA */}
      <div className="px-3 pt-3">
        <button onClick={() => setUploadOpen(true)} className="btn-primary w-full py-2.5">
          <UploadCloud className="h-4 w-4" />
          Upload File
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Quota Mini Card */}
      <div className="border-t border-slate-100 p-4">
        <Link
          to="/storage"
          onClick={() => setMobileOpen(false)}
          className="block rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 transition hover:border-blue-200 hover:bg-blue-50/30"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Storage Quota</span>
            <span className="font-mono text-slate-500">{usedPct}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200/80">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
              style={{ width: `${Math.min(100, usedPct)}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-[11px] text-slate-500">
            {formatBytes(usage?.usedBytes || 0)} of {usage?.maxAllowedFormatted || '15 MB'} used
          </p>
        </Link>

        {/* User Footer */}
        <div className="mt-3 flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">{user?.name}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Log out"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
            aria-label="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200/90 lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative h-full w-72 max-w-[85vw] border-r border-slate-200 shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Mobile / Utility Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/90 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <BrandLogo size="sm" />
          </div>
          <button
            onClick={() => setUploadOpen(true)}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Upload
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSuccess={(data) => {
          refreshUsage();
          onFileUploaded?.(data);
        }}
      />
    </div>
  );
}
