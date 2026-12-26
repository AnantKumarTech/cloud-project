import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, AlertCircle, ArrowRight, Plus, Loader2 } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { tenantAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function JoinTenantPage() {
  const { refreshAuth, activeTenant } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const code = inviteCode.trim().toUpperCase();
    if (code.length < 4) {
      return setError('Please enter a valid invitation code.');
    }

    setSubmitting(true);
    try {
      const { data } = await tenantAPI.join(code);
      await refreshAuth();
      toast.success(data.message || 'Joined workspace!');
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid invitation code.'));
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

      <div className="card w-full max-w-md p-7 shadow-soft">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Join a Workspace</h1>
            <p className="text-sm text-slate-500">
              Enter the 8-character invite code shared by your club owner.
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
            <label htmlFor="invite-code" className="label-text">Invitation Code</label>
            <input
              id="invite-code"
              type="text"
              required
              autoCapitalize="characters"
              placeholder="E.G., AB7K9P2Q"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              className="input-field text-center font-mono text-lg font-semibold uppercase tracking-[0.2em]"
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitting ? 'Joining Workspace...' : 'Join Workspace'}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-5 text-sm">
          <Link
            to="/create-tenant"
            className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create new workspace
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
