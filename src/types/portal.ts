export type UserRole = 'admin' | 'head' | 'intern';

export type TabId =
  | 'Time clock'
  | 'End of Day Statements'
  | 'Daily metrics'
  | 'Requests'
  | 'Team metrics'
  | 'Accounts'
  | 'Audit log'
  | 'Settings'
  | 'Password';

export interface PortalUser {
  id: string;
  name: string;
  role: UserRole;
  dept: string;
  req: number;
  off?: boolean;
  must?: boolean;
}

export interface ShiftRecord {
  id: string;
  user: string;
  in: number;
  out?: number;
}

export interface EodReport {
  id: string;
  user: string;
  date: string;
  text: string;
  createdAt: number;
  updatedAt?: number;
}

export interface MetricEntry {
  id: string;
  user: string;
  date: string;
  batch?: number;
  plat: string;
  cat: string;
  n: number;
  info: string;
  note: string;
}

export type RequestType =
  | 'Time correction'
  | 'Shift change'
  | 'Excuse lateness'
  | 'Appeal';

export type RequestStatus = 'Pending' | 'Approved' | 'Declined';

export interface PortalRequest {
  id: number;
  user: string;
  type: RequestType;
  date: string;
  detail: string;
  status: RequestStatus;
  ok: {
    head?: boolean;
    admin?: boolean;
  };
  shift?: number;
  out?: number;
  createdAt: number;
  decidedBy?: string;
  decidedAt?: number;
}

export interface AuditEntry {
  id: string;
  t: number;
  who: string;
  action: string;
  detail: string;
}

export interface PortalPolicy {
  orgName: string;
  shiftStartHour: number;
  shiftStartMinute: number;
  graceMinutes: number;
  ncnsMinutes: number;
  rollingDays: number;
  defaultRequiredHours: number;
}

export interface BootstrapPayload {
  user: PortalUser;
  users: PortalUser[];
  shifts: ShiftRecord[];
  eods: EodReport[];
  metrics: MetricEntry[];
  reqs: PortalRequest[];
  audit: AuditEntry[];
  policy: PortalPolicy;
  geminiConfigured: boolean;
}

export interface GeneratedMetricDraft {
  plat: string;
  cat: string;
  n: number;
  info: string;
}

export const PLATFORMS: Record<string, string[]> = {
  Shopify: [
    'Merchants Onboarded (Location & Shipping Profile Added)',
    'Merchant Product CSVs Created (via Gemini) & Imported',
    'Product Info Updated (Category, Type, Collections, Stock & Images)',
    'Shipping Profiles Updated (Merchant Products Added)',
    'Pili Website UI/UX Edits Completed',
  ],
  'Standby / Ad-Hoc IT Tasks': [
    'Threat Identification Logged (Pili Website)',
    'Backend Automation Research (Pili Backend)',
    'Team Metrics Compiled',
  ],
  GitHub: ['Commits / Pull Requests'],
};

export const ROLE_TABS: Record<UserRole, TabId[]> = {
  admin: [
    'Time clock',
    'End of Day Statements',
    'Daily metrics',
    'Requests',
    'Team metrics',
    'Accounts',
    'Audit log',
    'Settings',
    'Password',
  ],
  head: [
    'Time clock',
    'End of Day Statements',
    'Daily metrics',
    'Requests',
    'Team metrics',
    'Accounts',
    'Password',
  ],
  intern: [
    'Time clock',
    'End of Day Statements',
    'Daily metrics',
    'Requests',
    'Password',
  ],
};

export const SAMPLE_NOTES =
  'made 3 packaging profiles for Aloha Laced, checked packaging on all 14 Aloha Laced products, compiled metrics for the IT intern team';

export const SAMPLE_METRICS_DRAFT: GeneratedMetricDraft[] = [
  {
    plat: 'Shopify',
    cat: 'Shipping Profiles Updated (Merchant Products Added)',
    n: 3,
    info: 'Aloha Laced – 3 packaging profiles created',
  },
  {
    plat: 'Shopify',
    cat: 'Product Info Updated (Category, Type, Collections, Stock & Images)',
    n: 14,
    info: 'Aloha Laced – packaging checked on 14 products',
  },
  {
    plat: 'Standby / Ad-Hoc IT Tasks',
    cat: 'Team Metrics Compiled',
    n: 1,
    info: 'Compiled metrics for the IT intern team',
  },
];

export const DISCIPLINE_STEPS = [
  'None',
  'Verbal reminder',
  'Written notice',
  'Final written notice',
  'Improvement plan',
  'Early end review',
] as const;

export const NY_TZ = 'America/New_York';
export const PH_TZ = 'Asia/Manila';

export function formatEt(ts: number, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: NY_TZ, ...opts }).format(ts);
}

export function formatEtDay(ts: number): string {
  return formatEt(ts, { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function formatEtClock(ts: number): string {
  return formatEt(ts, { hour: 'numeric', minute: '2-digit' });
}

export function formatEtClockSeconds(ts: number): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: NY_TZ,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(ts);
}

export function formatEtZone(ts: number): string {
  return formatEt(ts, { timeZoneName: 'short' }).split(' ').pop() || 'ET';
}

export function formatPhClock(ts: number): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: PH_TZ,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(ts);
}

export function formatPhDate(ts: number): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: PH_TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(ts);
}

export function formatPhShort(ts: number): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: PH_TZ,
    hour: 'numeric',
    minute: '2-digit',
  }).format(ts);
}

export function formatLongEtDate(dateMdy: string): string {
  const parts = dateMdy.split('/');
  if (parts.length !== 3) return dateMdy;
  const d = new Date(Number(parts[2]), Number(parts[0]) - 1, Number(parts[1]), 12, 0, 0);
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function mdyToInputDate(mdy: string): string {
  const parts = mdy.split('/');
  if (parts.length !== 3) return '';
  return `${parts[2]}-${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
}

export function inputDateToMdy(val: string): string {
  if (!val || val.length < 10) return '';
  return `${val.slice(5, 7)}/${val.slice(8, 10)}/${val.slice(0, 4)}`;
}

export function getLateMinutes(ts: number, startHour = 11, startMinute = 0): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: NY_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(ts)
    .split(':')
    .map(Number);
  return h * 60 + m - (startHour * 60 + startMinute);
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function computeHours(shifts: ShiftRecord[], userId: string, now = Date.now()): number {
  return shifts
    .filter((s) => s.user === userId)
    .reduce((acc, s) => acc + ((s.out ?? now) - s.in) / 36e5, 0);
}

export interface LatenessSummary {
  late: number;
  graceUsed: number;
  excused: number;
  points: number;
  step: string;
}

export function computeLateness(
  shifts: ShiftRecord[],
  reqs: PortalRequest[],
  userId: string,
  policy: PortalPolicy,
  now = Date.now()
): LatenessSummary {
  const userShifts = shifts
    .filter((s) => s.user === userId)
    .slice()
    .sort((a, b) => a.in - b.in);
  const seen: Record<string, boolean> = {};
  const graceMonths: Record<string, boolean> = {};
  let points = 0;
  let late = 0;
  let graceUsed = 0;
  let excused = 0;
  const cutoff = now - policy.rollingDays * 864e5;

  for (const s of userShifts) {
    const d = formatEtDay(s.in);
    if (seen[d]) continue;
    seen[d] = true;

    const isExcused = reqs.some(
      (r) =>
        r.user === userId &&
        r.date === d &&
        r.status === 'Approved' &&
        (r.type === 'Excuse lateness' || r.type === 'Appeal')
    );
    const m = getLateMinutes(s.in, policy.shiftStartHour, policy.shiftStartMinute);
    if (m < 1) continue;
    if (isExcused) {
      excused++;
      continue;
    }
    late++;
    const mo = d.slice(0, 2) + d.slice(6);
    if (m <= policy.graceMinutes && !graceMonths[mo]) {
      graceMonths[mo] = true;
      graceUsed++;
      continue;
    }
    if (s.in > cutoff) {
      points++;
    }
  }

  return {
    late,
    graceUsed,
    excused,
    points,
    step: DISCIPLINE_STEPS[Math.min(points, DISCIPLINE_STEPS.length - 1)],
  };
}

export function getShiftPunctuality(
  shift: ShiftRecord,
  reqs: PortalRequest[],
  policy: PortalPolicy,
  allUserShifts: ShiftRecord[]
): { label: string; tone: 'good' | 'warn' | 'bad' | 'neutral' } {
  const d = formatEtDay(shift.in);
  const firstOfDay = allUserShifts
    .filter((s) => s.user === shift.user && formatEtDay(s.in) === d)
    .sort((a, b) => a.in - b.in)[0];

  if (!firstOfDay || firstOfDay.in !== shift.in) {
    return { label: 'Additional log', tone: 'neutral' };
  }
  const m = getLateMinutes(shift.in, policy.shiftStartHour, policy.shiftStartMinute);
  if (m < 1) return { label: 'On time', tone: 'good' };

  const excused = reqs.some(
    (r) =>
      r.user === shift.user &&
      r.date === d &&
      r.status === 'Approved' &&
      (r.type === 'Excuse lateness' || r.type === 'Appeal')
  );
  if (excused) return { label: `Excused (+${m}m)`, tone: 'neutral' };
  if (m <= policy.graceMinutes) return { label: `Grace (+${m}m)`, tone: 'warn' };
  return { label: `Late (+${m}m)`, tone: 'bad' };
}

export function buildShiftHeader(shift: ShiftRecord | undefined, now = Date.now()): string | null {
  if (!shift) return null;
  const end = shift.out ?? now;
  const mins = Math.max(0, Math.floor((end - shift.in) / 6e4));
  return `Logged in at: [${formatEtClock(shift.in)}] ${formatEtZone(shift.in)} - Logged out at: [${
    shift.out ? formatEtClock(end) : 'still clocked in'
  }] ${formatEtZone(end)} (${Math.floor(mins / 60)} Hours and ${mins % 60} Minutes) Present`;
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function csvCell(v: string | number): string {
  const s = String(v);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportDtrCsv(user: PortalUser, shifts: ShiftRecord[]): string {
  const userShifts = shifts
    .filter((s) => s.user === user.id)
    .slice()
    .sort((a, b) => a.in - b.in);
  const totalHours = userShifts
    .filter((s) => s.out)
    .reduce((a, s) => a + ((s.out ?? s.in) - s.in) / 36e5, 0);
  const lines = [
    ['PILÌ Daily Time Record', user.name, user.dept].map(csvCell).join(','),
    ['Date (ET)', 'Time in (ET)', 'Time out (ET)', 'Manila in', 'Hours'].map(csvCell).join(','),
    ...userShifts.map((s) =>
      [
        formatEtDay(s.in),
        formatEtClock(s.in),
        s.out ? formatEtClock(s.out) : 'Open',
        formatPhShort(s.in),
        s.out ? ((s.out - s.in) / 36e5).toFixed(2) : '',
      ]
        .map(csvCell)
        .join(',')
    ),
    ['Total', '', '', '', totalHours.toFixed(2)].map(csvCell).join(','),
    '',
    ['Intern signature', ''].map(csvCell).join(','),
    ['Supervisor signature', ''].map(csvCell).join(','),
  ];
  return lines.join('\n');
}

export function generateTempPassword(length = 14): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  const arr = new Uint32Array(1);
  const max = Math.floor(2 ** 32 / chars.length) * chars.length;
  let out = '';
  while (out.length < length) {
    crypto.getRandomValues(arr);
    if (arr[0] < max) {
      out += chars[arr[0] % chars.length];
    }
  }
  return out;
}
