import React, { useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Role } from '../types/domain';
import { formatDateTime } from '../utils/format';
import { ROLE_LABELS, ROLE_PERMISSIONS } from '../utils/rbac';

export const StaffAuditView: React.FC = () => {
  const {
    staffMembers,
    invitations,
    auditEvents,
    activeUser,
    activeShop,
    inviteStaff,
    acceptInvitationDemo,
    updateStaffRole,
    toggleStaffStatus,
  } = useStore();

  const [tab, setTab] = useState<'staff' | 'audit' | 'matrix'>('staff');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invRole, setInvRole] = useState<Role>('cashier');
  const [invError, setInvError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const tz = activeShop?.settings.timezone || 'Asia/Kolkata';

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    setInvError(null);
    const res = inviteStaff({ name: invName, email: invEmail, phone: invPhone, role: invRole });
    if (!res.ok) {
      setInvError(res.error || 'Unable to send invitation.');
      return;
    }
    setInviteOpen(false);
    setInvName('');
    setInvEmail('');
    setInvPhone('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Employees, Roles & Audit Log
          </h2>
          <p className="text-sm text-slate-500">
            Action-based RBAC permissions, single-use shop invitations, and immutable audit events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('staff')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'staff' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Staff ({staffMembers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Audit Trail ({auditEvents.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('matrix')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'matrix' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              RBAC Matrix
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setInvError(null);
              setInviteOpen(true);
            }}
            className="h-9 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite Staff</span>
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-800">
          {bannerMsg}
        </div>
      )}

      {tab === 'staff' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Assigned Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {staffMembers.map(({ user, membership }) => {
                  const isSelf = user.id === activeUser?.id;
                  return (
                    <tr key={membership.id}>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {user.name} {isSelf && <span className="text-xs text-slate-400">(You)</span>}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                        {user.email} · {user.phone}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={isSelf}
                          value={membership.role}
                          onChange={(e) => {
                            const res = updateStaffRole(membership.id, e.target.value as Role);
                            if (!res.ok) setBannerMsg(res.error || 'Failed');
                            else setBannerMsg(`Updated role for ${user.name}.`);
                          }}
                          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs disabled:bg-slate-100"
                        >
                          {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {membership.status === 'active' ? (
                          <span className="text-emerald-700 font-medium">Active</span>
                        ) : (
                          <span className="text-red-700 font-medium">Deactivated</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = toggleStaffStatus(membership.id);
                              if (!res.ok) setBannerMsg(res.error || 'Error');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            {membership.status === 'active' ? 'Deactivate' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {invitations.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Single-Use Shop Invitations
                </h3>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {invitations.map((inv) => (
                  <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900">
                        {inv.name} ({inv.email}) · {ROLE_LABELS[inv.role]}
                      </div>
                      <div className="text-slate-500 font-mono mt-0.5">
                        Token: {inv.token} · Status: {inv.status}
                      </div>
                    </div>
                    {inv.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => acceptInvitationDemo(inv.id)}
                        className="px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 hover:bg-teal-50 font-medium cursor-pointer whitespace-nowrap"
                      >
                        Accept Invite (Demo)
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor & Role</th>
                <th className="py-3 px-4">Action & Target</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {auditEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                    {formatDateTime(ev.timestamp, tz)}
                    <div className="font-mono text-[10px] text-slate-400">{ev.correlationId}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{ev.actorName}</div>
                    <div className="text-slate-500">{ROLE_LABELS[ev.actorRole]}</div>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-800">
                    <div>{ev.action}</div>
                    <div className="text-slate-500">
                      {ev.entityType}: {ev.entityRef}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 max-w-md">
                    <div>{ev.summary}</div>
                    {(ev.beforeValue || ev.afterValue) && (
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {ev.beforeValue} → {ev.afterValue}
                      </div>
                    )}
                    {ev.reason && <div className="text-slate-500 italic">Reason: {ev.reason}</div>}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                    <span
                      className={
                        ev.outcome === 'success'
                          ? 'text-emerald-700'
                          : ev.outcome === 'denied'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }
                    >
                      {ev.outcome.toUpperCase()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'matrix' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-teal-700" />
            <span>Action-Based RBAC Entitlements (Deny by Default)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(ROLE_LABELS) as Role[]).map((role) => (
              <div key={role} className="p-4 rounded-lg border border-slate-200 space-y-2">
                <div className="font-semibold text-sm text-slate-900">{ROLE_LABELS[role]}</div>
                <div className="flex flex-wrap gap-1.5">
                  {ROLE_PERMISSIONS[role].map((perm) => (
                    <span key={perm} className="text-[11px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      {perm}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite Staff Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleInvite}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Invite Staff Member</h3>
            {invError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {invError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  type="tel"
                  value={invPhone}
                  onChange={(e) => setInvPhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value as Role)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="cashier">Cashier</option>
                  <option value="inventory">Inventory Staff</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Create Invitation
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
