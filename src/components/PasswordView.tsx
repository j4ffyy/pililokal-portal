import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { type PortalUser, generateTempPassword } from '../types/portal';

interface PasswordViewProps {
  user: PortalUser;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export default function PasswordView({
  user,
  onChangePassword,
  onNotify,
}: PasswordViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      onNotify('Use at least 8 characters for the new password.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify('New password and confirmation do not match.', 'error');
      return;
    }
    setBusy(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify('Password updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update password.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = () => {
    const p = generateTempPassword(14);
    setNewPassword(p);
    setConfirmPassword(p);
  };

  return (
    <div className="max-w-lg">
      <form onSubmit={(e) => void handleSubmit(e)} className="bg-surface border border-line rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-lg font-normal text-ink">Change password</h2>
          <p className="text-xs text-ink-muted mt-1">
            {user.must
              ? 'Your account requires a new password before continuing.'
              : 'Use at least 8 characters. Avoid reusing passwords across accounts.'}
          </p>
        </div>

        {!user.must && (
          <div>
            <label htmlFor="pw-current" className="block text-xs text-ink-muted mb-1">
              Current password
            </label>
            <input
              id="pw-current"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm"
            />
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="pw-new" className="text-xs text-ink-muted">
              New password
            </label>
            <button
              type="button"
              onClick={handleGenerate}
              className="text-xs text-clay hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Generate strong password</span>
            </button>
          </div>
          <input
            id="pw-new"
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="8+ characters"
            className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono"
          />
        </div>

        <div>
          <label htmlFor="pw-confirm" className="block text-xs text-ink-muted mb-1">
            Confirm new password
          </label>
          <input
            id="pw-confirm"
            type="text"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="h-10 px-6 bg-clay hover:bg-clay-dark disabled:opacity-60 text-white text-sm font-medium rounded-md cursor-pointer"
        >
          {busy ? 'Saving…' : 'Update password'}
        </button>
      </form>
    </div>
  );
}
