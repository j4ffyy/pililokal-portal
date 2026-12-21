import { useState } from 'react';
import { Check, Copy, RefreshCw, Search } from 'lucide-react';
import {
  type PortalPolicy,
  type PortalUser,
  type UserRole,
  generateTempPassword,
} from '../types/portal';

interface AccountsViewProps {
  me: PortalUser;
  users: PortalUser[];
  policy: PortalPolicy;
  onCreateAccount: (payload: {
    name: string;
    id: string;
    role: UserRole;
    dept: string;
    req: number;
    password: string;
  }) => Promise<{ createdUser: string; createdPassword: string }>;
  onToggleAccount: (id: string) => Promise<void>;
  onResetPassword: (id: string) => Promise<{ userId: string; tempPassword: string }>;
  onUpdateReqHours: (id: string, req: number) => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export default function AccountsView({
  me,
  users,
  policy,
  onCreateAccount,
  onToggleAccount,
  onResetPassword,
  onUpdateReqHours,
  onNotify,
}: AccountsViewProps) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [dept, setDept] = useState(me.dept);
  const [role, setRole] = useState<UserRole>('intern');
  const [reqHours, setReqHours] = useState(policy.defaultRequiredHours);
  const [password, setPassword] = useState(() => generateTempPassword());
  const [search, setSearch] = useState('');
  const [oneTimeSecret, setOneTimeSecret] = useState<{ userId: string; password: string } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await onCreateAccount({
        name: name.trim(),
        id: username.trim().toLowerCase(),
        role: me.role === 'head' ? 'intern' : role,
        dept: me.role === 'head' ? me.dept : dept.trim(),
        req: reqHours,
        password,
      });
      setOneTimeSecret({ userId: res.createdUser, password: res.createdPassword });
      setName('');
      setUsername('');
      setPassword(generateTempPassword());
      onNotify(`Created account for ${res.createdUser}. Copy the temporary password now.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create account.', 'error');
    }
  };

  const handleReset = async (userId: string) => {
    try {
      const res = await onResetPassword(userId);
      setOneTimeSecret({ userId: res.userId, password: res.tempPassword });
      onNotify(`Temporary password issued for ${res.userId}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to reset password.', 'error');
    }
  };

  const copySecret = async () => {
    if (!oneTimeSecret) return;
    try {
      await navigator.clipboard.writeText(oneTimeSecret.password);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      onNotify('Copy failed. Highlight and copy manually.', 'error');
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.id.toLowerCase().includes(q) ||
      u.dept.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8">
      {/* One-time generated password callout */}
      {oneTimeSecret && (
        <div className="bg-clay-tint border border-clay-soft rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm">
            <div className="font-medium text-ink">
              Temporary password for <span className="font-mono">{oneTimeSecret.userId}</span>
            </div>
            <div className="text-xs text-ink-muted mt-0.5">
              Copy and share securely. This password is shown once and must be changed on next sign-in.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <code className="px-3 py-2 bg-surface border border-line rounded-md font-mono text-sm text-ink select-all">
              {oneTimeSecret.password}
            </code>
            <button
              type="button"
              onClick={() => void copySecret()}
              className="h-9 px-3 bg-clay hover:bg-clay-dark text-white text-xs rounded-md flex items-center gap-1.5 cursor-pointer"
            >
              {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => setOneTimeSecret(null)}
              className="h-9 px-3 text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Create Account Form */}
      <form onSubmit={(e) => void handleCreate(e)} className="bg-surface border border-line rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-lg font-normal text-ink">Create account</h2>
          <p className="text-xs text-ink-muted">
            {me.role === 'head'
              ? `Department heads can create intern accounts inside ${me.dept}.`
              : 'Provision new intern, department head, or admin accounts.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="acct-name" className="block text-xs text-ink-muted mb-1">
              Full name
            </label>
            <input
              id="acct-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Carlo Mendoza"
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm"
            />
          </div>
          <div>
            <label htmlFor="acct-un" className="block text-xs text-ink-muted mb-1">
              Username
            </label>
            <input
              id="acct-un"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. carlo.mendoza"
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="acct-dept" className="block text-xs text-ink-muted mb-1">
              Department
            </label>
            <input
              id="acct-dept"
              value={me.role === 'head' ? me.dept : dept}
              disabled={me.role === 'head'}
              onChange={(e) => setDept(e.target.value)}
              className="w-full h-10 px-3 bg-surface disabled:bg-canvas border border-line rounded-md text-sm"
            />
          </div>
          <div>
            <label htmlFor="acct-role" className="block text-xs text-ink-muted mb-1">
              Role
            </label>
            <select
              id="acct-role"
              value={me.role === 'head' ? 'intern' : role}
              disabled={me.role === 'head'}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full h-10 px-3 bg-surface disabled:bg-canvas border border-line rounded-md text-sm"
            >
              <option value="intern">Intern</option>
              {me.role === 'admin' && <option value="head">Department head</option>}
              {me.role === 'admin' && <option value="admin">Admin</option>}
            </select>
          </div>
          <div>
            <label htmlFor="acct-req" className="block text-xs text-ink-muted mb-1">
              Required hours
            </label>
            <input
              id="acct-req"
              type="number"
              min={1}
              max={2000}
              value={reqHours}
              onChange={(e) => setReqHours(Number(e.target.value))}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="acct-pw" className="block text-xs text-ink-muted mb-1">
              Temporary password
            </label>
            <div className="flex gap-1.5">
              <input
                id="acct-pw"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="flex-1 min-w-0 h-10 px-3 bg-surface border border-line rounded-md text-xs font-mono"
              />
              <button
                type="button"
                aria-label="Generate new temporary password"
                onClick={() => setPassword(generateTempPassword())}
                className="h-10 w-10 flex items-center justify-center bg-surface border border-line hover:bg-clay-tint rounded-md text-ink-muted hover:text-ink cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="h-10 px-5 bg-clay hover:bg-clay-dark text-white text-sm font-medium rounded-md cursor-pointer"
        >
          Create account
        </button>
      </form>

      {/* Roster */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-line">
          <h2 className="text-lg font-normal text-ink">Directory ({filtered.length})</h2>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search accounts…"
              className="h-9 pl-8 pr-3 bg-surface border border-line rounded-md text-xs text-ink w-52"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted bg-canvas/60">
                <th className="text-left font-medium px-6 py-3">Name</th>
                <th className="text-left font-medium px-4 py-3">Role</th>
                <th className="text-left font-medium px-4 py-3">Department</th>
                <th className="text-left font-medium px-4 py-3">Required hours</th>
                <th className="text-left font-medium px-4 py-3">Status</th>
                <th className="text-right font-medium px-6 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="border-b border-line/70 last:border-b-0 hover:bg-canvas/50">
                  <td className="px-6 py-3">
                    <div className="text-ink font-normal">{u.name}</div>
                    <div className="text-xs text-ink-muted font-mono">@{u.id}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink capitalize">{u.role}</td>
                  <td className="px-4 py-3 text-xs text-ink-muted">{u.dept}</td>
                  <td className="px-4 py-3">
                    {u.id !== me.id && u.role === 'intern' ? (
                      <input
                        type="number"
                        aria-label={`Required hours for ${u.name}`}
                        defaultValue={u.req}
                        min={1}
                        max={2000}
                        onBlur={(e) => {
                          const val = Math.floor(Number(e.target.value));
                          if (val >= 1 && val !== u.req) {
                            void onUpdateReqHours(u.id, val);
                          }
                        }}
                        className="w-20 h-8 px-2 bg-surface border border-line rounded text-xs font-mono tabular-nums"
                      />
                    ) : (
                      <span className="font-mono text-xs tabular-nums text-ink-muted">
                        {u.role === 'intern' ? `${u.req}h` : '—'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className={u.off ? 'text-[#9b2c2c]' : 'text-[#2d6a4f]'}>
                      {u.off ? 'Deactivated' : u.must ? 'Password reset' : 'Active'}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right">
                    {u.id !== me.id ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReset(u.id)}
                          className="h-8 px-2.5 text-xs text-ink border border-line hover:bg-clay-tint rounded cursor-pointer whitespace-nowrap"
                        >
                          Reset password
                        </button>
                        <button
                          type="button"
                          onClick={() => void onToggleAccount(u.id)}
                          className="h-8 px-2.5 text-xs text-[#9b2c2c] border border-line hover:bg-[#fdf2f2] rounded cursor-pointer whitespace-nowrap"
                        >
                          {u.off ? 'Reactivate' : 'Deactivate'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-ink-muted">You</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
