import { useState } from 'react';
import { Download } from 'lucide-react';
import { type PortalPolicy } from '../types/portal';

interface SettingsViewProps {
  policy: PortalPolicy;
  geminiConfigured: boolean;
  onSavePolicy: (policy: PortalPolicy) => Promise<void>;
  onExportWorkspace: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export default function SettingsView({
  policy,
  geminiConfigured,
  onSavePolicy,
  onExportWorkspace,
  onNotify,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<PortalPolicy>(policy);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSavePolicy(draft);
      onNotify('Workspace attendance policy saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-2xl">
      <form onSubmit={(e) => void handleSave(e)} className="bg-surface border border-line rounded-lg p-6 space-y-5">
        <div>
          <h2 className="text-lg font-normal text-ink">Attendance policy</h2>
          <p className="text-xs text-ink-muted">
            Adjust shift schedules, grace windows, and rolling point thresholds across the portal.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-org" className="block text-xs text-ink-muted mb-1">
              Workspace name
            </label>
            <input
              id="set-org"
              value={draft.orgName}
              onChange={(e) => setDraft({ ...draft, orgName: e.target.value })}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-req" className="block text-xs text-ink-muted mb-1">
              Default required hours
            </label>
            <input
              id="set-req"
              type="number"
              min={20}
              max={2000}
              value={draft.defaultRequiredHours}
              onChange={(e) =>
                setDraft({ ...draft, defaultRequiredHours: Number(e.target.value) })
              }
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-hour" className="block text-xs text-ink-muted mb-1">
              Shift start hour (0–23 ET)
            </label>
            <input
              id="set-hour"
              type="number"
              min={0}
              max={23}
              value={draft.shiftStartHour}
              onChange={(e) => setDraft({ ...draft, shiftStartHour: Number(e.target.value) })}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-min" className="block text-xs text-ink-muted mb-1">
              Shift start minute (ET)
            </label>
            <input
              id="set-min"
              type="number"
              min={0}
              max={59}
              value={draft.shiftStartMinute}
              onChange={(e) => setDraft({ ...draft, shiftStartMinute: Number(e.target.value) })}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-grace" className="block text-xs text-ink-muted mb-1">
              Monthly grace (minutes)
            </label>
            <input
              id="set-grace"
              type="number"
              min={0}
              max={60}
              value={draft.graceMinutes}
              onChange={(e) => setDraft({ ...draft, graceMinutes: Number(e.target.value) })}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-ncns" className="block text-xs text-ink-muted mb-1">
              No-show alert threshold (minutes)
            </label>
            <input
              id="set-ncns"
              type="number"
              min={5}
              max={240}
              value={draft.ncnsMinutes}
              onChange={(e) => setDraft({ ...draft, ncnsMinutes: Number(e.target.value) })}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-days" className="block text-xs text-ink-muted mb-1">
              Rolling point window (days)
            </label>
            <input
              id="set-days"
              type="number"
              min={7}
              max={365}
              value={draft.rollingDays}
              onChange={(e) => setDraft({ ...draft, rollingDays: Number(e.target.value) })}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-6 bg-clay hover:bg-clay-dark disabled:opacity-60 text-white text-sm font-medium rounded-md cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save policy'}
          </button>
        </div>
      </form>

      <div className="bg-surface border border-line rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-lg font-normal text-ink">AI reporting & backups</h2>
          <p className="text-xs text-ink-muted mt-1">
            EoD report formatting and Daily Metrics extraction run through the server-side Gemini integration
            {geminiConfigured
              ? ' and are ready to use.'
              : '. Set GEMINI_API_KEY in your server environment to enable live generation.'}
          </p>
        </div>

        <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-ink-muted">
            Export users, shifts, EoD reports, metrics, requests, and audit events as JSON.
          </div>
          <button
            type="button"
            onClick={() => void onExportWorkspace()}
            className="h-9 px-4 bg-surface hover:bg-clay-tint border border-line text-ink text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON backup</span>
          </button>
        </div>
      </div>
    </div>
  );
}
