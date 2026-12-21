import { useState } from 'react';
import { Search } from 'lucide-react';
import { type AuditEntry, formatEtClock, formatEtDay } from '../types/portal';

interface AuditLogViewProps {
  audit: AuditEntry[];
}

export default function AuditLogView({ audit }: AuditLogViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('All');

  const actions = ['All', ...new Set(audit.map((a) => a.action))];
  const filtered = audit.filter((a) => {
    const matchesAction = actionFilter === 'All' || a.action === actionFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      a.who.toLowerCase().includes(q) ||
      a.action.toLowerCase().includes(q) ||
      a.detail.toLowerCase().includes(q);
    return matchesAction && matchesQuery;
  });

  return (
    <div className="bg-surface border border-line rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-line">
        <div>
          <h2 className="text-lg font-normal text-ink">Audit log</h2>
          <p className="text-xs text-ink-muted">
            Showing {filtered.length} of {audit.length} recent events in Eastern Time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user or detail…"
              className="h-9 pl-8 pr-3 bg-surface border border-line rounded-md text-xs w-48"
            />
          </div>
          <select
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-9 px-3 bg-surface border border-line rounded-md text-xs"
          >
            {actions.map((act) => (
              <option key={act} value={act}>
                {act === 'All' ? 'All actions' : act}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-ink-muted bg-canvas/60">
              <th className="text-left font-medium px-6 py-3">Time (ET)</th>
              <th className="text-left font-medium px-4 py-3">User</th>
              <th className="text-left font-medium px-4 py-3">Action</th>
              <th className="text-left font-medium px-6 py-3">Detail</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-10 text-center text-ink-muted">
                  No audit events match your search.
                </td>
              </tr>
            ) : (
              filtered.map((a) => (
                <tr key={a.id} className="border-b border-line/70 last:border-b-0 hover:bg-canvas/50">
                  <td className="px-6 py-2.5 font-mono text-xs tabular-nums text-ink-muted whitespace-nowrap">
                    {formatEtDay(a.t)} {formatEtClock(a.t)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-ink whitespace-nowrap">
                    {a.who}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-ink whitespace-nowrap">{a.action}</td>
                  <td className="px-6 py-2.5 text-xs text-ink-muted">{a.detail || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
