import { useCallback, useEffect, useState } from 'react';
import { Copy, Check, RefreshCw, Shield, User, Trash2, KeyRound } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import ConfirmModal from '../components/ConfirmModal';
import { TableRowSkeleton } from '../components/Skeletons';
import { tenantAPI, getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/format';

export default function MembersPage() {
  const { activeTenant, refreshAuth } = useAuth();
  const toast = useToast();

  const [members, setMembers] = useState([]);
  const [inviteCode, setInviteCode] = useState(activeTenant?.inviteCode || '');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const isOwner = activeTenant?.role === 'owner';

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await tenantAPI.members();
      setMembers(data.members || []);
      if (data.inviteCode) setInviteCode(data.inviteCode);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load members.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleCopyCode = async () => {
    if (!inviteCode) return;
    await navigator.clipboard.writeText(inviteCode);
    setCopied(true);
    toast.success('Invite code copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const { data } = await tenantAPI.regenerateInvite();
      setInviteCode(data.inviteCode);
      await refreshAuth();
      toast.success('Invitation code regenerated.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not regenerate invite code.'));
    } finally {
      setRegenerating(false);
    }
  };

  const handleRoleToggle = async (member) => {
    const newRole = member.role === 'owner' ? 'member' : 'owner';
    try {
      const { data } = await tenantAPI.updateMemberRole(member.membershipId, newRole);
      toast.success(data.message);
      loadMembers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update role.'));
    }
  };

  const handleRemoveConfirm = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const { data } = await tenantAPI.removeMember(removeTarget.membershipId);
      toast.success(data.message);
      setRemoveTarget(null);
      loadMembers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not remove member.'));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <DashboardLayout>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Team Members</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage access, invitations, and Owner/Member roles for {activeTenant?.name}.
        </p>
      </div>

      {/* Invite Code Card (Visible to Owners) */}
      {isOwner && inviteCode && (
        <div className="card mt-6 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Workspace Invitation Code</h2>
                <p className="text-xs text-slate-500">
                  Share this code with trusted ABES members so they can join as a Member.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 font-mono text-base font-bold tracking-[0.18em] text-slate-900">
                {inviteCode}
              </span>
              <button onClick={handleCopyCode} className="btn-primary px-3 py-2 text-xs">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                onClick={handleRegenerate}
                disabled={regenerating}
                className="btn-secondary px-3 py-2 text-xs"
                title="Invalidate old code and create a new one"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                Rotate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Members Table */}
      <div className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Active Members ({members.length})
          </h2>
        </div>

        {loading ? (
          <TableRowSkeleton rows={4} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Member</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Joined</th>
                  {isOwner && <th className="px-6 py-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.membershipId} className="hover:bg-slate-50/60">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                          {m.name?.charAt(0)?.toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">
                            {m.name}{' '}
                            {m.isCurrentUser && (
                              <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">{m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          m.role === 'owner'
                            ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/70'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {m.role === 'owner' ? <Shield className="h-3 w-3" /> : <User className="h-3 w-3" />}
                        {m.role}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500">{formatDate(m.joinedAt)}</td>
                    {isOwner && (
                      <td className="px-6 py-4 text-right">
                        {!m.isCurrentUser && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => handleRoleToggle(m)}
                              className="btn-secondary px-2.5 py-1.5 text-xs"
                            >
                              Make {m.role === 'owner' ? 'Member' : 'Owner'}
                            </button>
                            <button
                              onClick={() => setRemoveTarget(m)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Remove member"
                              aria-label="Remove member"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(removeTarget)}
        title="Remove member?"
        description={`${removeTarget?.name} will immediately lose access to ${activeTenant?.name}'s files and activity logs.`}
        confirmLabel="Remove Member"
        loading={removing}
        onConfirm={handleRemoveConfirm}
        onClose={() => setRemoveTarget(null)}
      />
    </DashboardLayout>
  );
}
