import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import {
  type EodReport,
  type PortalPolicy,
  type PortalRequest,
  type PortalUser,
  type ShiftRecord,
  computeHours,
  computeLateness,
  downloadCsv,
  exportDtrCsv,
  formatEt,
  formatEtDay,
  getLateMinutes,
} from '../types/portal';

interface TeamMetricsViewProps {
  users: PortalUser[];
  shifts: ShiftRecord[];
  reqs: PortalRequest[];
  eods: EodReport[];
  policy: PortalPolicy;
  onAuditDtr: (userId: string) => Promise<void>;
}

export default function TeamMetricsView({
  users,
  shifts,
  reqs,
  eods,
  policy,
  onAuditDtr,
}: TeamMetricsViewProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');

  const now = Date.now();
  const interns = users.filter((u) => u.role === 'intern');
  const depts = ['All', ...new Set(interns.map((u) => u.dept))];

  const filtered = interns.filter((u) => {
    const matchesDept = deptFilter === 'All' || u.dept === deptFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q || u.name.toLowerCase().includes(q) || u.id.toLowerCase().includes(q);
    return matchesDept && matchesQuery;
  });

  const clockedInCount = interns.filter((u) =>
    shifts.some((s) => s.user === u.id && !s.out)
  ).length;
  const pendingRequests = reqs.filter((r) => r.status === 'Pending').length;

  const isWeekend = ['Sat', 'Sun'].includes(formatEt(now, { weekday: 'short' }));
  const lateThresholdExceeded =
    getLateMinutes(now, policy.shiftStartHour, policy.shiftStartMinute) >
    policy.ncnsMinutes;
  const todayStr = formatEtDay(now);

  const alerts: Array<{ user: string; detail: string; severity: 'bad' | 'warn' }> = [];
  for (const u of interns) {
    if (u.off) continue;
    const l = computeLateness(shifts, reqs, u.id, policy, now);
    if (
      !isWeekend &&
      lateThresholdExceeded &&
      !shifts.some((s) => s.user === u.id && formatEtDay(s.in) === todayStr)
    ) {
      alerts.push({
        user: u.name,
        detail: `No time-in recorded today after ${policy.ncnsMinutes}m past shift start (check for NCNS).`,
        severity: 'bad',
      });
    }
    if (l.points > 0) {
      alerts.push({
        user: u.name,
        detail: `${l.points} active point(s) in the last ${policy.rollingDays} days · Step: ${l.step}`,
        severity: l.points >= 3 ? 'bad' : 'warn',
      });
    }
  }

  const handleDownload = async (u: PortalUser) => {
    downloadCsv(`DTR-${u.id}.csv`, exportDtrCsv(u, shifts));
    await onAuditDtr(u.id);
  };

  return (
    <div className="space-y-8">
      {/* 4-column unboxed KPI strip */}
      <div className="bg-surface border border-line rounded-lg p-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
        <div>
          <div className="text-xs text-ink-muted">Active interns</div>
          <div className="mt-1 text-3xl font-light text-ink font-mono tabular-nums">
            {interns.filter((u) => !u.off).length}
          </div>
        </div>
        <div>
          <div className="text-xs text-ink-muted">Clocked in now</div>
          <div className="mt-1 text-3xl font-light text-[#2d6a4f] font-mono tabular-nums">
            {clockedInCount}
          </div>
        </div>
        <div>
          <div className="text-xs text-ink-muted">Pending requests</div>
          <div className="mt-1 text-3xl font-light text-ink font-mono tabular-nums">
            {pendingRequests}
          </div>
        </div>
        <div>
          <div className="text-xs text-ink-muted">Attendance alerts</div>
          <div
            className={`mt-1 text-3xl font-light font-mono tabular-nums ${
              alerts.length > 0 ? 'text-[#9b2c2c]' : 'text-ink'
            }`}
          >
            {alerts.length}
          </div>
        </div>
      </div>

      {/* Team Table */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-line">
          <h2 className="text-lg font-normal text-ink">Intern progress & attendance</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search intern…"
                className="h-9 pl-8 pr-3 bg-surface border border-line rounded-md text-xs text-ink w-44"
              />
            </div>
            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-9 px-3 bg-surface border border-line rounded-md text-xs text-ink"
            >
              {depts.map((d) => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All departments' : d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted bg-canvas/60">
                <th className="text-left font-medium px-6 py-3">Intern</th>
                <th className="text-left font-medium px-4 py-3">Dept</th>
                <th className="text-left font-medium px-4 py-3 min-w-[160px]">Hours / Required</th>
                <th className="text-right font-medium px-4 py-3">Late days</th>
                <th className="text-right font-medium px-4 py-3">Points ({policy.rollingDays}d)</th>
                <th className="text-left font-medium px-4 py-3">Next action</th>
                <th className="text-right font-medium px-4 py-3">EoDs</th>
                <th className="text-right font-medium px-6 py-3">DTR</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-ink-muted">
                    No interns match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const h = computeHours(shifts, u.id, now);
                  const pct = Math.min(100, (h / Math.max(1, u.req)) * 100);
                  const l = computeLateness(shifts, reqs, u.id, policy, now);
                  const eodCount = eods.filter((e) => e.user === u.id).length;
                  const stepTone =
                    l.points >= 3
                      ? 'text-[#9b2c2c]'
                      : l.points >= 1
                        ? 'text-[#a16207]'
                        : 'text-ink-muted';
                  return (
                    <tr
                      key={u.id}
                      className="border-b border-line/70 last:border-b-0 hover:bg-canvas/50"
                    >
                      <td className="px-6 py-3">
                        <div className="text-ink font-normal">
                          {u.name}
                          {u.off && <span className="ml-1.5 text-xs text-ink-muted">(Inactive)</span>}
                        </div>
                        <div className="text-xs text-ink-muted font-mono">@{u.id}</div>
                      </td>
                      <td className="px-4 py-3 text-ink-muted text-xs">{u.dept}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1">
                          <span className="text-ink">{h.toFixed(1)}h</span>
                          <span className="text-ink-muted">{u.req}h</span>
                        </div>
                        <div className="h-1.5 w-full bg-clay-tint rounded-full overflow-hidden">
                          <div className="h-full bg-clay" style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                        {l.late}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                        {l.points}
                      </td>
                      <td className={`px-4 py-3 text-xs font-medium ${stepTone}`}>{l.step}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                        {eodCount}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDownload(u)}
                          className="h-8 px-2.5 text-xs text-clay border border-line hover:bg-clay-tint rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          <span>CSV</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendance Alerts */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-line">
          <h2 className="text-lg font-normal text-ink">Attendance alerts</h2>
          <p className="text-xs text-ink-muted">
            Automated checks based on your {policy.graceMinutes}-minute monthly grace and {policy.rollingDays}-day rolling point window.
          </p>
        </div>
        <div className="divide-y divide-line">
          {alerts.length === 0 ? (
            <div className="px-6 py-8 text-sm text-ink-muted text-center">
              All clear — no attendance alerts right now.
            </div>
          ) : (
            alerts.map((a, idx) => (
              <div key={idx} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-medium text-ink">{a.user}</span>
                  <span className="mx-1.5 text-ink-muted">·</span>
                  <span className={a.severity === 'bad' ? 'text-[#9b2c2c]' : 'text-[#a16207]'}>
                    {a.detail}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
