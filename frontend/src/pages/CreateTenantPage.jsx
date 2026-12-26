import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, AlertCircle, ArrowRight, KeyRound, Loader2 } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { tenantAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function CreateTenantPage() {
  const { refreshAuth, activeTenant } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', category: 'Club', description: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.name.trim().length < 2) {
      return setError('Organization name must be at least 2 characters.');
    }

    setSubmitting(true);
    try {
      const { data } = await tenantAPI.create({
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
      });
      await refreshAuth();
      toast.success(`Workspace "${data.tenant.name}" created! Invite code: ${data.tenant.inviteCode}`);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create workspace.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="mb-8">
        <Link to={activeTenant ? '/dashboard' : '/'}>
          <BrandLogo size="lg" showTagline />
        </Link>
      </div>

      <div className="card w-full max-w-lg p-7 shadow-soft">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/70">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Create a Workspace</h1>
            <p className="text-sm text-slate-500">
              You&apos;ll be assigned as Owner with 15 MB of private cloud storage.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="tenant-name" className="label-text">Club / Department Name</label>
            <input
              id="tenant-name"
              type="text"
              required
              placeholder="e.g., ABES Coding Club"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="tenant-category" className="label-text">Category</label>
            <select
              id="tenant-category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="input-field"
            >
              <option value="Club">Student Club</option>
              <option value="Department">Department</option>
              <option value="Society">Technical Society</option>
              <option value="Lab">Research Lab</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label htmlFor="tenant-desc" className="label-text">Description (optional)</label>
            <textarea
              id="tenant-desc"
              rows={3}
              maxLength={280}
              placeholder="Shared assets, event posters, proposals, and club documents."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field resize-none"
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitting ? 'Creating Workspace...' : 'Create Workspace'}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-5 text-sm">
          <Link
            to="/join-tenant"
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <KeyRound className="h-4 w-4" />
            Have an invite code? Join workspace
          </Link>
          {activeTenant && (
            <Link to="/dashboard" className="font-medium text-slate-500 hover:text-slate-800">
              Back
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
