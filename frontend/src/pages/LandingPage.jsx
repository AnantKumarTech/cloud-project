import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  History,
  Link2,
  HardDrive,
  Sparkles,
  Users,
  ArrowRight,
  FileCheck2,
  Lock,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Strict Tenant Isolation',
    desc: 'Every ABES club and department runs in an isolated workspace with verified membership checks and RBAC.',
  },
  {
    icon: HardDrive,
    title: '15 MB Quota & Deduplication',
    desc: 'Transparent real-time quota enforcement with per-tenant SHA-256 content deduplication to maximize space.',
  },
  {
    icon: History,
    title: 'Automatic Version Control',
    desc: 'Re-uploading the same filename creates a new version, retains the latest 3, and lets you restore anytime.',
  },
  {
    icon: Link2,
    title: '10-Minute Expiring Links',
    desc: 'Share securely with cryptographically random tokens that automatically expire with HTTP 410 enforcement.',
  },
  {
    icon: FileCheck2,
    title: 'Magic-Byte Verification',
    desc: 'Accepts only verified PDF, PNG, JPG, JPEG, and DOCX files—blocking spoofed extensions at the API layer.',
  },
  {
    icon: Users,
    title: 'Team Roles & Audit Logs',
    desc: 'Invite members via code, assign Owner/Member roles, and track every upload, download, share, and restore.',
  },
];

const PARAMS = [
  { label: 'Storage Quota', value: '15 MB', sub: 'per workspace' },
  { label: 'Share-Link Expiry', value: '10 min', sub: 'strict HTTP 410' },
  { label: 'Version History', value: 'Latest 3', sub: 'auto-evicts oldest' },
  { label: 'Allowed Formats', value: '5 types', sub: 'PDF, PNG, JPG, JPEG, DOCX' },
];

export default function LandingPage() {
  const { isAuthenticated, activeTenant } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/">
            <BrandLogo size="sm" showTagline />
          </Link>
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                to={activeTenant ? '/dashboard' : '/create-tenant'}
                className="btn-primary py-2 text-xs sm:text-sm"
              >
                Open Workspace <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="text-sm font-medium text-slate-600 hover:text-slate-900">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary py-2 text-xs sm:text-sm">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
              Private cloud file sharing built for ABES clubs &amp; departments
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              CampusDrive gives every student organization an isolated workspace with real cloud object
              storage, automatic 3-version history, SHA-256 deduplication, and 10-minute expiring share links.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to={isAuthenticated ? '/dashboard' : '/register'} className="btn-primary w-full px-6 py-3 text-sm sm:w-auto">
                {isAuthenticated ? 'Go to Dashboard' : 'Create Free Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/join-tenant" className="btn-secondary w-full px-6 py-3 text-sm sm:w-auto">
                Join with Invite Code
              </Link>
            </div>
          </div>

          {/* System Parameters Strip */}
          <div className="mx-auto mt-16 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {PARAMS.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200/90 bg-slate-50/70 px-4 py-4 text-center"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {item.label}
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900">{item.value}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{item.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Engineered for security, zero cost, and reliability
          </h2>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Built on React, Express, MongoDB Atlas, and private Supabase Object Storage.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="card p-6 transition hover:-translate-y-0.5 hover:shadow-soft"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/70">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Zero-trust Callout */}
      <section className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 py-14 sm:px-6 lg:flex-row lg:px-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                No public bucket URLs. Ever.
              </h3>
              <p className="mt-1 max-w-xl text-sm text-slate-600">
                All uploads stay inside a private Supabase bucket and stream strictly through the
                Express API after JWT, tenant membership, or share-token TTL validation.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/register" className="btn-primary whitespace-nowrap">
              <Sparkles className="h-4 w-4" />
              Launch Workspace
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-slate-50 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">CampusDrive</span>
            <span>•</span>
            <span>Cloud Hackathon 2026 — Problem 3</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-slate-800">Login</Link>
            <Link to="/register" className="hover:text-slate-800">Register</Link>
            <Link to="/join-tenant" className="hover:text-slate-800">Join Workspace</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
