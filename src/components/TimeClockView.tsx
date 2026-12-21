import { useEffect, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  type PortalPolicy,
  type PortalRequest,
  type PortalUser,
  type ShiftRecord,
  computeHours,
  computeLateness,
  downloadCsv,
  exportDtrCsv,
  formatDuration,
  formatEtClock,
  formatEtClockSeconds,
  formatEtDay,
  formatEtZone,
  formatPhClock,
  formatPhDate,
  formatPhShort,
  getShiftPunctuality,
} from '../types/portal';

interface TimeClockViewProps {
  user: PortalUser;
  shifts: ShiftRecord[];
  reqs: PortalRequest[];
  policy: PortalPolicy;
  onPunch: () => Promise<void>;
  onAuditDtr: (userId: string) => Promise<void>;
  busy: boolean;
}

export default function TimeClockView({
  user,
  shifts,
  reqs,
  policy,
  onPunch,
  onAuditDtr,
  busy,
}: TimeClockViewProps) {
  const [now, setNow] = useState(Date.now());
  const [showDtrPreview, setShowDtrPreview] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const myShifts = shifts
    .filter((s) => s.user === user.id)
    .slice()
    .sort((a, b) => b.in - a.in);
  const openShift = myShifts.find((s) => !s.out);
  const totalHours = computeHours(shifts, user.id, now);
  const progressPct = Math.min(100, (totalHours / Math.max(1, user.req)) * 100);
  const remainingHours = Math.max(0, user.req - totalHours);
  const estDaysLeft = Math.ceil(remainingHours / 7.5);
  const lateness = computeLateness(shifts, reqs, user.id, policy, now);
  const startLabel = `${policy.shiftStartHour > 12 ? policy.shiftStartHour - 12 : policy.shiftStartHour}:${String(policy.shiftStartMinute).padStart(2, '0')} ${policy.shiftStartHour >= 12 ? 'PM' : 'AM'} ET`;

  const handleDownloadDtr = async () => {
    downloadCsv(`DTR-${user.id}.csv`, exportDtrCsv(user, shifts));
    await onAuditDtr(user.id);
  };

  return (
    <div className="space-y-8">
      {/* Live Dual Clock & Primary Punch Area */}
      <div className="bg-surface border border-line rounded-lg p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="space-y-2">
            <p className="text-xs text-ink-muted">
              Company time · America/New_York ({formatEtZone(now)})
            </p>
            <div className="text-4xl sm:text-5xl font-light tracking-tight text-clay font-mono tabular-nums">
              {formatEtClockSeconds(now)}
            </div>
            <p className="text-sm text-ink-muted tabular-nums">
              Manila: <span className="font-mono text-ink">{formatPhClock(now)}</span> ·{' '}
              {formatPhDate(now)}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-3 lg:min-w-[260px]">
            <div className="text-sm text-ink-muted">
              {openShift ? (
                <span>
                  <span className="text-[#2d6a4f] font-medium">Clocked in</span> since{' '}
                  <span className="font-mono text-ink tabular-nums">
                    {formatEtClock(openShift.in)} {formatEtZone(openShift.in)}
                  </span>
                </span>
              ) : (
                <span>Not clocked in today</span>
              )}
            </div>

            {openShift && (
              <div className="text-lg font-mono tabular-nums text-ink">
                Elapsed: {formatDuration(now - openShift.in)}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void onPunch()}
              className={`w-full sm:w-auto min-w-[200px] h-12 px-8 rounded-md text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${
                openShift
                  ? 'bg-ink hover:bg-ink/90 text-white'
                  : 'bg-clay hover:bg-clay-dark text-white'
              }`}
            >
              {busy ? 'Saving…' : openShift ? 'Time out' : 'Time in'}
            </button>
          </div>
        </div>

        {/* 4-column unboxed summary strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-8 pt-6 border-t border-line">
          <div>
            <div className="text-xs text-ink-muted">Completed hours</div>
            <div className="mt-1 text-2xl font-light text-ink font-mono tabular-nums">
              {totalHours.toFixed(2)}
              <span className="text-sm text-ink-muted font-sans"> / {user.req}h</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Scheduled start</div>
            <div className="mt-1 text-2xl font-light text-ink tabular-nums">{startLabel}</div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Points ({policy.rollingDays} days)</div>
            <div className="mt-1 text-2xl font-light text-ink font-mono tabular-nums">
              {lateness.points}
              <span className="text-sm text-ink-muted font-sans"> · {lateness.step}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">Est. shifts left</div>
            <div className="mt-1 text-2xl font-light text-ink font-mono tabular-nums">
              {remainingHours <= 0 ? 'Done' : `~${estDaysLeft} days`}
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-6">
          <div className="flex items-center justify-between text-xs text-ink-muted mb-2">
            <span>Required hours progress</span>
            <span className="font-mono tabular-nums">{progressPct.toFixed(1)}%</span>
          </div>
          <div className="h-2 w-full bg-clay-tint rounded-full overflow-hidden">
            <div
              className="h-full bg-clay transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Shift history table */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-line">
          <div>
            <h2 className="text-lg font-normal text-ink">Recent shifts</h2>
            <p className="text-xs text-ink-muted">
              First time-in each day is measured against {startLabel} ({policy.graceMinutes}-min monthly grace).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDtrPreview(true)}
              className="h-9 px-3.5 text-xs font-medium text-ink bg-surface border border-line hover:bg-clay-tint rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print DTR</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadDtr()}
              className="h-9 px-3.5 text-xs font-medium text-white bg-clay hover:bg-clay-dark rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted bg-canvas/60">
                <th className="text-left font-medium px-6 py-3">Date (ET)</th>
                <th className="text-left font-medium px-4 py-3">Time in (ET)</th>
                <th className="text-left font-medium px-4 py-3">Time out (ET)</th>
                <th className="text-left font-medium px-4 py-3">Manila in</th>
                <th className="text-right font-medium px-4 py-3">Hours</th>
                <th className="text-left font-medium px-6 py-3">Punctuality</th>
              </tr>
            </thead>
            <tbody>
              {myShifts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-ink-muted">
                    No shifts logged yet. Click Time in above to start your first shift.
                  </td>
                </tr>
              ) : (
                myShifts.map((s) => {
                  const punct = getShiftPunctuality(s, reqs, policy, myShifts);
                  const toneClass =
                    punct.tone === 'good'
                      ? 'text-[#2d6a4f]'
                      : punct.tone === 'warn'
                        ? 'text-[#a16207]'
                        : punct.tone === 'bad'
                          ? 'text-[#9b2c2c]'
                          : 'text-ink-muted';
                  const durationH = ((s.out ?? now) - s.in) / 36e5;
                  return (
                    <tr
                      key={s.id}
                      className="border-b border-line/70 last:border-b-0 hover:bg-canvas/50"
                    >
                      <td className="px-6 py-3 font-mono tabular-nums text-ink">
                        {formatEtDay(s.in)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-ink">
                        {formatEtClock(s.in)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-ink">
                        {s.out ? formatEtClock(s.out) : 'Open'}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-ink-muted">
                        {formatPhShort(s.in)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                        {durationH.toFixed(2)}
                      </td>
                      <td className={`px-6 py-3 text-xs font-medium ${toneClass}`}>
                        {punct.label}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable DTR Preview Modal */}
      {showDtrPreview && (
        <div
          className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Printable Daily Time Record"
        >
          <div className="bg-surface border border-line rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-line no-print">
              <h3 className="text-base font-medium text-ink">Printable DTR</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-3.5 text-xs font-medium bg-clay hover:bg-clay-dark text-white rounded-md cursor-pointer"
                >
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setShowDtrPreview(false)}
                  aria-label="Close"
                  className="h-9 w-9 flex items-center justify-center text-ink-muted hover:text-ink rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-8 overflow-y-auto text-sm">
              <div className="flex items-start justify-between border-b border-ink pb-4 mb-6">
                <div>
                  <div className="text-2xl font-light text-clay">{policy.orgName}</div>
                  <div className="text-xs text-ink-muted">Daily Time Record (DTR)</div>
                </div>
                <div className="text-right text-xs text-ink">
                  <div className="font-medium">{user.name}</div>
                  <div className="text-ink-muted">
                    {user.dept} · @{user.id}
                  </div>
                </div>
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ink">
                    <th className="text-left py-2">Date (ET)</th>
                    <th className="text-left py-2">Time in</th>
                    <th className="text-left py-2">Time out</th>
                    <th className="text-right py-2">Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {myShifts
                    .slice()
                    .reverse()
                    .map((s) => (
                      <tr key={s.id} className="border-b border-line">
                        <td className="py-1.5 font-mono tabular-nums">{formatEtDay(s.in)}</td>
                        <td className="py-1.5 font-mono tabular-nums">{formatEtClock(s.in)}</td>
                        <td className="py-1.5 font-mono tabular-nums">
                          {s.out ? formatEtClock(s.out) : 'Open'}
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums">
                          {s.out ? ((s.out - s.in) / 36e5).toFixed(2) : '—'}
                        </td>
                      </tr>
                    ))}
                  <tr className="font-medium">
                    <td colSpan={3} className="py-3">
                      Total completed hours (of {user.req}h required)
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums">
                      {myShifts
                        .filter((s) => s.out)
                        .reduce((a, s) => a + ((s.out ?? s.in) - s.in) / 36e5, 0)
                        .toFixed(2)}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="grid grid-cols-2 gap-12 mt-14 pt-4 text-xs">
                <div className="border-t border-ink pt-2">Intern signature & date</div>
                <div className="border-t border-ink pt-2">Supervisor signature & date</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
