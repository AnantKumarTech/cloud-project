import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Lock, Building2, LogOut, Plus, KeyRound, Loader2 } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { authAPI, getErrorMessage, TOKEN_KEY } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SettingsPage() {
  const { user, activeTenant, workspaces, refreshAuth, switchWorkspace, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [savingPassword, setSavingPassword] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await authAPI.updateProfile({ name: name.trim() });
      await refreshAuth();
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (passwords.newPassword.length < 8) {
      return toast.error('New password must be at least 8 characters.');
    }
    if (passwords.newPassword !== passwords.confirm) {
      return toast.error('New passwords do not match.');
    }
    setSavingPassword(true);
    try {
      const { data } = await authAPI.changePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      if (data.token) localStorage.setItem(TOKEN_KEY, data.token);
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password updated. Other sessions have been signed out.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.info('Signed out safely.');
    navigate('/login');
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Profile &amp; Settings</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your personal account, security credentials, and workspace memberships.
          </p>
        </div>

        {/* Profile Card */}
        <form onSubmit={handleProfileSave} className="card p-6">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <User className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">Profile Information</h2>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-name" className="label-text">Full Name</label>
              <input
                id="set-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="set-email" className="label-text">Email Address</label>
              <input id="set-email" type="email" disabled value={user?.email || ''} className="input-field" />
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button type="submit" disabled={savingProfile} className="btn-primary py-2 text-xs">
              {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>

        {/* Password Card */}
        <form onSubmit={handlePasswordSave} className="card p-6">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Lock className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">Change Password</h2>
          </div>
          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="cur-pw" className="label-text">Current Password</label>
              <input
                id="cur-pw"
                type="password"
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="new-pw" className="label-text">New Password</label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  minLength={8}
                  value={passwords.newPassword}
                  onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="cfm-pw" className="label-text">Confirm New Password</label>
                <input
                  id="cfm-pw"
                  type="password"
                  required
                  value={passwords.confirm}
                  onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button type="submit" disabled={savingPassword} className="btn-primary py-2 text-xs">
              {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Update Password
            </button>
          </div>
        </form>

        {/* Workspaces Card */}
        <div className="card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">Your Workspaces</h2>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/join-tenant" className="btn-secondary px-3 py-1.5 text-xs">
                <KeyRound className="h-3.5 w-3.5" /> Join
              </Link>
              <Link to="/create-tenant" className="btn-primary px-3 py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Create
              </Link>
            </div>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {workspaces.map((ws) => {
              const active = String(ws.tenantId) === String(activeTenant?.id);
              return (
                <div key={ws.tenantId} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{ws.name}</p>
                    <p className="text-xs text-slate-500">
                      {ws.category} • Role: <span className="capitalize">{ws.role}</span>
                    </p>
                  </div>
                  {active ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      Active
                    </span>
                  ) : (
                    <button
                      onClick={async () => {
                        await switchWorkspace(ws.tenantId);
                        toast.success(`Switched to ${ws.name}.`);
                      }}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Switch
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Sign Out */}
        <div className="card flex items-center justify-between p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Sign Out</h2>
            <p className="text-xs text-slate-500">
              Revokes your current JWT token on the server and clears this browser session.
            </p>
          </div>
          <button onClick={handleLogout} className="btn-danger py-2 text-xs">
            <LogOut className="h-4 w-4" />
            Log Out
          </button>
        </div>
      </div>
    </DashboardLayout>
  );
}
