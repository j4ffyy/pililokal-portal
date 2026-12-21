import { useState } from 'react';
import {
  type PortalRequest,
  type PortalUser,
  type RequestStatus,
  type RequestType,
  type ShiftRecord,
  formatEtClock,
  formatEtDay,
  inputDateToMdy,
} from '../types/portal';

interface RequestsViewProps {
  user: PortalUser;
  users: PortalUser[];
  shifts: ShiftRecord[];
  reqs: PortalRequest[];
  onSubmitRequest: (payload: {
    type: RequestType;
    date?: string;
    detail: string;
    shift?: number;
    out?: number;
  }) => Promise<void>;
  onDecide: (id: number, approve: boolean) => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const REQUEST_TYPES: RequestType[] = [
  'Time correction',
  'Shift change',
  'Excuse lateness',
  'Appeal',
];

export default function RequestsView({
  user,
  users,
  shifts,
  reqs,
  onSubmitRequest,
  onDecide,
  onNotify,
}: RequestsViewProps) {
  const [type, setType] = useState<RequestType>('Time correction');
  const [dateInput, setDateInput] = useState('');
  const [selectedShiftIn, setSelectedShiftIn] = useState<string>('');
  const [correctedOut, setCorrectedOut] = useState('');
  const [detail, setDetail] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | RequestStatus>('Pending');
  const [submitting, setSubmitting] = useState(false);

  const myShifts = shifts
    .filter((s) => s.user === user.id)
    .slice()
    .sort((a, b) => b.in - a.in)
    .slice(0, 15);

  const effectiveShiftIn = selectedShiftIn || (myShifts[0] ? String(myShifts[0].in) : '');
  const userNameMap = new Map(users.map((u) => [u.id, u.name]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail.trim()) {
      onNotify('Add a reason, schedule note, or proof link.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (type === 'Time correction') {
        const shiftTs = Number(effectiveShiftIn);
        const outTs = new Date(correctedOut).getTime();
        if (!shiftTs || !Number.isFinite(outTs)) {
          onNotify('Select a recorded shift and a corrected time out.', 'error');
          setSubmitting(false);
          return;
        }
        await onSubmitRequest({
          type,
          detail: detail.trim(),
          shift: shiftTs,
          out: outTs,
        });
      } else {
        const mdy = inputDateToMdy(dateInput);
        if (!mdy) {
          onNotify('Pick a date (New York) for this request.', 'error');
          setSubmitting(false);
          return;
        }
        await onSubmitRequest({
          type,
          date: mdy,
          detail: detail.trim(),
        });
      }
      setDetail('');
      setCorrectedOut('');
      setDateInput('');
      onNotify('Request submitted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const counts = {
    Pending: reqs.filter((r) => r.status === 'Pending').length,
    Approved: reqs.filter((r) => r.status === 'Approved').length,
    Declined: reqs.filter((r) => r.status === 'Declined').length,
    All: reqs.length,
  };

  const filtered = reqs
    .filter((r) => statusFilter === 'All' || r.status === statusFilter)
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="space-y-8">
      {/* New Request Composer */}
      <form onSubmit={(e) => void handleSubmit(e)} className="bg-surface border border-line rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-lg font-normal text-ink">New request</h2>
          <p className="text-xs text-ink-muted">
            Shift changes require approval from both your supervisor and HR/Admin. Approved excuses automatically recalculate attendance points.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="req-type" className="block text-xs text-ink-muted mb-1">
              Request type
            </label>
            <select
              id="req-type"
              value={type}
              onChange={(e) => setType(e.target.value as RequestType)}
              className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm text-ink"
            >
              {REQUEST_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {type === 'Time correction' ? (
            <>
              <div>
                <label htmlFor="req-shift" className="block text-xs text-ink-muted mb-1">
                  Recorded shift
                </label>
                <select
                  id="req-shift"
                  value={effectiveShiftIn}
                  onChange={(e) => setSelectedShiftIn(e.target.value)}
                  className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm text-ink font-mono"
                >
                  {myShifts.length === 0 ? (
                    <option value="">No shifts yet</option>
                  ) : (
                    myShifts.map((s) => (
                      <option key={s.id} value={String(s.in)}>
                        {formatEtDay(s.in)} · in {formatEtClock(s.in)}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="req-out" className="block text-xs text-ink-muted mb-1">
                  Correct time out (local time)
                </label>
                <input
                  id="req-out"
                  type="datetime-local"
                  value={correctedOut}
                  onChange={(e) => setCorrectedOut(e.target.value)}
                  className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm text-ink font-mono"
                />
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="req-date" className="block text-xs text-ink-muted mb-1">
                Date (New York)
              </label>
              <input
                id="req-date"
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm text-ink font-mono"
              />
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder="Reason, updated schedule details, or proof link"
            className="flex-1 h-10 px-3.5 bg-surface border border-line rounded-md text-sm text-ink"
          />
          <button
            type="submit"
            disabled={submitting}
            className="h-10 px-6 bg-clay hover:bg-clay-dark disabled:opacity-60 text-white text-sm font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
          >
            {submitting ? 'Sending…' : 'Send request'}
          </button>
        </div>
      </form>

      {/* Queue */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-line">
          <h2 className="text-lg font-normal text-ink">Requests queue</h2>
          <div className="flex items-center gap-1 p-1 bg-canvas rounded-md border border-line">
            {(['Pending', 'Approved', 'Declined', 'All'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'bg-surface text-ink font-medium shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab} ({counts[tab]})
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-line">
          {filtered.length === 0 ? (
            <div className="px-6 py-10 text-sm text-ink-muted text-center">
              No {statusFilter.toLowerCase()} requests right now.
            </div>
          ) : (
            filtered.map((r) => {
              const canDecide =
                r.status === 'Pending' && user.role !== 'intern' && r.user !== user.id;
              const statusColor =
                r.status === 'Approved'
                  ? 'text-[#2d6a4f]'
                  : r.status === 'Declined'
                    ? 'text-[#9b2c2c]'
                    : 'text-[#a16207]';
              return (
                <div
                  key={r.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="font-medium text-ink">
                        {userNameMap.get(r.user) ?? r.user}
                      </span>
                      <span className="text-ink-muted">·</span>
                      <span className="text-ink">{r.type}</span>
                      <span className="text-ink-muted">·</span>
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        {r.date}
                      </span>
                      <span className="text-ink-muted">·</span>
                      <span className={`text-xs font-medium ${statusColor}`}>
                        {r.status}
                      </span>
                    </div>
                    <p className="text-sm text-ink-muted">{r.detail}</p>
                    {r.type === 'Shift change' && r.status === 'Pending' && (
                      <div className="text-xs text-ink-muted pt-0.5">
                        Dual approval: Supervisor{' '}
                        <span className={r.ok.head ? 'text-[#2d6a4f] font-medium' : 'text-ink'}>
                          {r.ok.head ? 'Approved' : 'Pending'}
                        </span>
                        <span className="mx-1.5">·</span>
                        HR / Admin{' '}
                        <span className={r.ok.admin ? 'text-[#2d6a4f] font-medium' : 'text-ink'}>
                          {r.ok.admin ? 'Approved' : 'Pending'}
                        </span>
                      </div>
                    )}
                  </div>

                  {canDecide && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onDecide(r.id, true)}
                        className="h-9 px-4 bg-clay hover:bg-clay-dark text-white text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDecide(r.id, false)}
                        className="h-9 px-4 bg-surface hover:bg-[#fdf2f2] border border-line text-[#9b2c2c] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
