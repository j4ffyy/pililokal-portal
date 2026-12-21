import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type UserRole = 'admin' | 'head' | 'intern';
type RequestType = 'Time correction' | 'Shift change' | 'Excuse lateness' | 'Appeal';
type RequestStatus = 'Pending' | 'Approved' | 'Declined';

interface StoredUser {
  id: string;
  name: string;
  role: UserRole;
  dept: string;
  req: number;
  salt: string;
  passHash: string;
  off?: boolean;
  must?: boolean;
}

interface PublicUser {
  id: string;
  name: string;
  role: UserRole;
  dept: string;
  req: number;
  off?: boolean;
  must?: boolean;
}

interface ShiftRecord {
  id: string;
  user: string;
  in: number;
  out?: number;
}

interface EodReport {
  id: string;
  user: string;
  date: string;
  text: string;
  createdAt: number;
  updatedAt?: number;
}

interface MetricEntry {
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

interface PortalRequest {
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

interface AuditEntry {
  id: string;
  t: number;
  who: string;
  action: string;
  detail: string;
}

interface PortalPolicy {
  orgName: string;
  shiftStartHour: number;
  shiftStartMinute: number;
  graceMinutes: number;
  ncnsMinutes: number;
  rollingDays: number;
  defaultRequiredHours: number;
}

interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: number;
}

const NY_TZ = 'America/New_York';
const GEMINI_MODEL = 'gemini-helium';

const PLATFORMS: Record<string, string[]> = {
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

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

function formatEtDay(ts: number): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: NY_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ts);
}

function formatEtClock(ts: number): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: NY_TZ,
    hour: 'numeric',
    minute: '2-digit',
  }).format(ts);
}

function formatEtZone(ts: number): string {
  return (
    new Intl.DateTimeFormat('en-US', {
      timeZone: NY_TZ,
      timeZoneName: 'short',
    })
      .format(ts)
      .split(' ')
      .pop() || 'ET'
  );
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function generateId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function generatePassword(length = 14): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  let out = '';
  while (out.length < length) {
    const idx = crypto.randomInt(0, chars.length);
    out += chars[idx];
  }
  return out;
}

function makeUser(
  id: string,
  name: string,
  pw: string,
  role: UserRole,
  dept: string,
  req: number
): StoredUser {
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    id,
    name,
    role,
    dept,
    req,
    salt,
    passHash: hashPassword(pw, salt),
  };
}

function toPublicUser(u: StoredUser): PublicUser {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    dept: u.dept,
    req: u.req,
    off: u.off,
    must: u.must,
  };
}

// Helper to produce an epoch timestamp at a specific New York wall-clock time N days ago.
function nyTimeDaysAgo(daysAgo: number, hour: number, minute: number): number {
  const base = new Date(Date.now() - daysAgo * 864e5);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: NY_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(base);
  const y = Number(parts.find((p) => p.type === 'year')?.value ?? 2026);
  const m = Number(parts.find((p) => p.type === 'month')?.value ?? 1);
  const d = Number(parts.find((p) => p.type === 'day')?.value ?? 1);
  // Start with UTC assumption then adjust using New York offset at that instant.
  const guessUtc = Date.UTC(y, m - 1, d, hour, minute, 0);
  const tzName = new Intl.DateTimeFormat('en-US', {
    timeZone: NY_TZ,
    timeZoneName: 'shortOffset',
  })
    .format(guessUtc)
    .split(' ')
    .pop();
  const offsetMatch = tzName?.match(/GMT([+-]\d+)/);
  const offsetHours = offsetMatch ? Number(offsetMatch[1]) : -5;
  return guessUtc - offsetHours * 36e5;
}

const now = Date.now();
const todayMdy = formatEtDay(now);
const yesterdayMdy = formatEtDay(now - 864e5);
const twoDaysAgoMdy = formatEtDay(now - 2 * 864e5);

const state: {
  users: StoredUser[];
  shifts: ShiftRecord[];
  eods: EodReport[];
  metrics: MetricEntry[];
  reqs: PortalRequest[];
  audit: AuditEntry[];
  policy: PortalPolicy;
  sessions: Map<string, SessionRecord>;
} = {
  users: [
    makeUser('admin', 'Camille Soriano', 'Admin@12345', 'admin', 'Management', 360),
    makeUser('head', 'Diego Navarro', 'Head@12345', 'head', 'IT', 360),
    makeUser('intern', 'Maya Bautista', 'Intern@12345', 'intern', 'IT', 360),
    makeUser('sofia.reyes', 'Sofia Reyes', 'Sofia@12345', 'intern', 'IT', 360),
    makeUser('mateo.cruz', 'Mateo Cruz', 'Mateo@12345', 'intern', 'IT', 360),
    makeUser('lena.santos', 'Lena Santos', 'Lena@12345', 'intern', 'Merchandising', 300),
  ],
  shifts: [
    // Maya Bautista (demo intern)
    { id: 'sh_m1', user: 'intern', in: nyTimeDaysAgo(7, 10, 52), out: nyTimeDaysAgo(7, 18, 28) },
    { id: 'sh_m2', user: 'intern', in: nyTimeDaysAgo(6, 10, 57), out: nyTimeDaysAgo(6, 18, 12) },
    { id: 'sh_m3', user: 'intern', in: nyTimeDaysAgo(5, 11, 7), out: nyTimeDaysAgo(5, 18, 30) }, // grace used
    { id: 'sh_m4', user: 'intern', in: nyTimeDaysAgo(4, 10, 54), out: nyTimeDaysAgo(4, 18, 20) },
    { id: 'sh_m5', user: 'intern', in: nyTimeDaysAgo(3, 10, 49), out: nyTimeDaysAgo(3, 18, 15) },
    { id: 'sh_m6', user: 'intern', in: nyTimeDaysAgo(2, 10, 55), out: nyTimeDaysAgo(2, 18, 22) },
    { id: 'sh_m7', user: 'intern', in: nyTimeDaysAgo(1, 10, 50), out: nyTimeDaysAgo(1, 18, 26) },
    // Sofia Reyes (IT) - 2 late entries
    { id: 'sh_s1', user: 'sofia.reyes', in: nyTimeDaysAgo(6, 10, 55), out: nyTimeDaysAgo(6, 18, 10) },
    { id: 'sh_s2', user: 'sofia.reyes', in: nyTimeDaysAgo(5, 11, 8), out: nyTimeDaysAgo(5, 18, 24) }, // grace
    { id: 'sh_s3', user: 'sofia.reyes', in: nyTimeDaysAgo(4, 11, 19), out: nyTimeDaysAgo(4, 18, 30) }, // +1 pt
    { id: 'sh_s4', user: 'sofia.reyes', in: nyTimeDaysAgo(2, 10, 58), out: nyTimeDaysAgo(2, 18, 20) },
    { id: 'sh_s5', user: 'sofia.reyes', in: nyTimeDaysAgo(1, 10, 53), out: nyTimeDaysAgo(1, 18, 16) },
    // Mateo Cruz (IT) - strong record
    { id: 'sh_c1', user: 'mateo.cruz', in: nyTimeDaysAgo(6, 10, 45), out: nyTimeDaysAgo(6, 18, 15) },
    { id: 'sh_c2', user: 'mateo.cruz', in: nyTimeDaysAgo(4, 10, 50), out: nyTimeDaysAgo(4, 18, 10) },
    { id: 'sh_c3', user: 'mateo.cruz', in: nyTimeDaysAgo(2, 10, 48), out: nyTimeDaysAgo(2, 18, 35) },
    { id: 'sh_c4', user: 'mateo.cruz', in: nyTimeDaysAgo(1, 10, 51), out: nyTimeDaysAgo(1, 18, 18) },
    // Lena Santos (Merchandising)
    { id: 'sh_l1', user: 'lena.santos', in: nyTimeDaysAgo(5, 10, 56), out: nyTimeDaysAgo(5, 18, 12) },
    { id: 'sh_l2', user: 'lena.santos', in: nyTimeDaysAgo(3, 11, 22), out: nyTimeDaysAgo(3, 18, 25) }, // +1 pt
    { id: 'sh_l3', user: 'lena.santos', in: nyTimeDaysAgo(1, 10, 59), out: nyTimeDaysAgo(1, 18, 20) },
  ],
  eods: [
    {
      id: 'eod_1',
      user: 'intern',
      date: yesterdayMdy,
      createdAt: nyTimeDaysAgo(1, 18, 28),
      text: `Logged in at: [10:50 AM] ${formatEtZone(nyTimeDaysAgo(1, 10, 50))} - Logged out at: [6:26 PM] ${formatEtZone(nyTimeDaysAgo(1, 18, 26))} (7 Hours and 36 Minutes) Present\n\n✓ Created 3 packaging profiles for Aloha Laced in Shopify.\n✓ Verified packaging dimensions across 14 Aloha Laced catalog products.\n✓ Compiled daily activity metrics for the IT intern team.`,
    },
    {
      id: 'eod_2',
      user: 'sofia.reyes',
      date: yesterdayMdy,
      createdAt: nyTimeDaysAgo(1, 18, 18),
      text: `Logged in at: [10:53 AM] ${formatEtZone(nyTimeDaysAgo(1, 10, 53))} - Logged out at: [6:16 PM] ${formatEtZone(nyTimeDaysAgo(1, 18, 16))} (7 Hours and 23 Minutes) Present\n\n✓ Onboarded 2 lokal merchants with pickup location and shipping profiles.\n✓ Cleaned product CSV tags and collections for 22 apparel SKUs.\n✓ Opened 1 pull request refining mobile navigation padding.`,
    },
    {
      id: 'eod_3',
      user: 'intern',
      date: twoDaysAgoMdy,
      createdAt: nyTimeDaysAgo(2, 18, 25),
      text: `Logged in at: [10:55 AM] ${formatEtZone(nyTimeDaysAgo(2, 10, 55))} - Logged out at: [6:22 PM] ${formatEtZone(nyTimeDaysAgo(2, 18, 22))} (7 Hours and 27 Minutes) Present\n\n✓ Updated storefront collection banners and alt text for 8 featured products.\n✓ Documented 2 suspicious spam form entries in the Pili Website threat log.`,
    },
  ],
  metrics: [
    {
      id: 'met_1',
      user: 'intern',
      date: todayMdy,
      plat: 'Shopify',
      cat: 'Shipping Profiles Updated (Merchant Products Added)',
      n: 3,
      info: 'Aloha Laced – 3 packaging profiles created',
      note: '',
    },
    {
      id: 'met_2',
      user: 'intern',
      date: todayMdy,
      plat: 'Shopify',
      cat: 'Product Info Updated (Category, Type, Collections, Stock & Images)',
      n: 14,
      info: 'Aloha Laced – packaging checked on 14 products',
      note: '',
    },
    {
      id: 'met_3',
      user: 'sofia.reyes',
      date: todayMdy,
      plat: 'Shopify',
      cat: 'Merchants Onboarded (Location & Shipping Profile Added)',
      n: 2,
      info: 'Hiraya Crafts & Baybayin Goods',
      note: '',
    },
    {
      id: 'met_4',
      user: 'mateo.cruz',
      date: todayMdy,
      plat: 'GitHub',
      cat: 'Commits / Pull Requests',
      n: 2,
      info: 'PR #48 checkout validation & PR #49 image compression',
      note: '',
    },
    {
      id: 'met_5',
      user: 'intern',
      date: yesterdayMdy,
      plat: 'Standby / Ad-Hoc IT Tasks',
      cat: 'Team Metrics Compiled',
      n: 1,
      info: 'Compiled daily summary sheet for IT intern team',
      note: '',
    },
    {
      id: 'met_6',
      user: 'mateo.cruz',
      date: yesterdayMdy,
      plat: 'Standby / Ad-Hoc IT Tasks',
      cat: 'Threat Identification Logged (Pili Website)',
      n: 2,
      info: 'Blocked automated bot POST probes on contact form',
      note: '',
    },
  ],
  reqs: [
    {
      id: 1001,
      user: 'sofia.reyes',
      type: 'Excuse lateness',
      date: formatEtDay(nyTimeDaysAgo(4, 11, 19)),
      detail: 'Scheduled university capstone defense ran 15 minutes over. Advisor note submitted.',
      status: 'Pending',
      ok: {},
      createdAt: nyTimeDaysAgo(3, 12, 5),
    },
    {
      id: 1002,
      user: 'mateo.cruz',
      type: 'Shift change',
      date: formatEtDay(now + 2 * 864e5),
      detail: 'Temporary 12:00 PM – 7:30 PM ET schedule for Friday exam week.',
      status: 'Pending',
      ok: { head: true },
      createdAt: nyTimeDaysAgo(1, 14, 40),
    },
    {
      id: 1003,
      user: 'intern',
      type: 'Time correction',
      date: formatEtDay(nyTimeDaysAgo(7, 10, 52)),
      detail: 'Forgot to punch out after Shopify CSV import wrapped up (time out 6:28 PM ET).',
      status: 'Approved',
      ok: { head: true },
      createdAt: nyTimeDaysAgo(6, 10, 58),
      decidedBy: 'head',
      decidedAt: nyTimeDaysAgo(6, 11, 30),
    },
  ],
  audit: [
    { id: 'aud_1', t: nyTimeDaysAgo(1, 18, 28), who: 'intern', action: 'EoD saved', detail: `Report for ${yesterdayMdy}` },
    { id: 'aud_2', t: nyTimeDaysAgo(1, 14, 42), who: 'head', action: 'Request approved', detail: 'mateo.cruz Shift change (supervisor sign-off)' },
    { id: 'aud_3', t: nyTimeDaysAgo(1, 14, 40), who: 'mateo.cruz', action: 'Request sent', detail: 'Shift change' },
    { id: 'aud_4', t: nyTimeDaysAgo(1, 10, 50), who: 'intern', action: 'Time in', detail: 'Shift started on time' },
    { id: 'aud_5', t: nyTimeDaysAgo(2, 18, 25), who: 'intern', action: 'EoD saved', detail: `Report for ${twoDaysAgoMdy}` },
    { id: 'aud_6', t: nyTimeDaysAgo(3, 12, 5), who: 'sofia.reyes', action: 'Request sent', detail: 'Excuse lateness' },
    { id: 'aud_7', t: nyTimeDaysAgo(6, 11, 30), who: 'head', action: 'Request approved', detail: 'intern Time correction' },
  ],
  policy: {
    orgName: 'PILÌ',
    shiftStartHour: 11,
    shiftStartMinute: 0,
    graceMinutes: 10,
    ncnsMinutes: 30,
    rollingDays: 90,
    defaultRequiredHours: 360,
  },
  sessions: new Map(),
};

function addAudit(who: string, action: string, detail = ''): void {
  state.audit.unshift({
    id: generateId('aud'),
    t: Date.now(),
    who,
    action,
    detail: String(detail).slice(0, 240),
  });
  if (state.audit.length > 500) {
    state.audit.length = 500;
  }
}

function getTeamUsers(me: StoredUser): StoredUser[] {
  return state.users.filter(
    (u) =>
      me.role === 'admin' ||
      (me.role === 'head' && u.dept === me.dept && u.role === 'intern') ||
      u.id === me.id
  );
}

function getTeamIds(me: StoredUser): Set<string> {
  return new Set(getTeamUsers(me).map((u) => u.id));
}

function buildBootstrap(me: StoredUser) {
  const teamUsers = getTeamUsers(me);
  const teamIds = new Set(teamUsers.map((u) => u.id));
  return {
    user: toPublicUser(me),
    users: teamUsers.map(toPublicUser),
    shifts: state.shifts.filter((s) => teamIds.has(s.user)),
    eods: state.eods.filter((e) => teamIds.has(e.user)),
    metrics: state.metrics.filter((m) => teamIds.has(m.user)),
    reqs: state.reqs.filter((r) => teamIds.has(r.user)),
    audit: me.role === 'admin' ? state.audit.slice(0, 200) : [],
    policy: state.policy,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
  };
}

function getAuthUser(req: express.Request): StoredUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const sess = state.sessions.get(token);
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    state.sessions.delete(token);
    return null;
  }
  const user = state.users.find((u) => u.id === sess.userId && !u.off);
  return user ?? null;
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const user = getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  res.locals.user = user;
  next();
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|401|403|PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 502,
      message: 'Gemini API access failed. Verify GEMINI_API_KEY in your server environment.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      status: 429,
      message: 'Gemini rate limit reached. Please try again in a moment.',
    };
  }
  return { status: 502, message: `Gemini request failed: ${msg}` };
}

async function generateEodWithGemini(notes: string): Promise<string> {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: notes,
    system_instruction:
      'Turn an intern\'s rough notes into an end-of-day report. Output only bullet lines, each starting with "✓ ", in past tense, professional and concise. Use only facts in the notes. Never add tasks, numbers, names or outcomes. Do not include a header or times.',
    store: false,
  });
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty report.');
  }
  return text;
}

async function generateMetricsWithGemini(
  notes: string
): Promise<Array<{ plat: string; cat: string; n: number; info: string }>> {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: notes,
    system_instruction:
      'Turn work notes into daily metrics. Return only a JSON array of objects {"plat":string,"cat":string,"n":integer,"info":string}. plat is the platform. Reuse these platforms and categories when they truly fit, otherwise write a short appropriate one: ' +
      JSON.stringify(PLATFORMS) +
      '. n is the count stated in the notes, or 1 if none is stated. info is a short factual detail or link from the notes. Never invent tasks, numbers, names or links.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            plat: { type: 'string' },
            cat: { type: 'string' },
            n: { type: 'integer' },
            info: { type: 'string' },
          },
          required: ['plat', 'cat', 'n', 'info'],
        },
      },
    },
  });
  const raw = interaction.output_text?.trim() || '[]';
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Gemini returned an unexpected metrics format.');
  }
  return parsed
    .filter(
      (x): x is { plat: string; cat: string; n: number; info?: string } =>
        Boolean(x && typeof x.plat === 'string' && typeof x.cat === 'string' && Number(x.n) >= 1)
    )
    .map((x) => ({
      plat: x.plat.trim().slice(0, 120),
      cat: x.cat.trim().slice(0, 180),
      n: Math.max(1, Math.floor(Number(x.n))),
      info: String(x.info ?? '').trim().slice(0, 260),
    }));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!username || !password) {
      res.status(400).json({ error: 'Enter your username and password.' });
      return;
    }
    const user = state.users.find((u) => u.id === username && !u.off);
    if (!user || !verifyPassword(password, user.salt, user.passHash)) {
      addAudit(username || 'guest', 'Failed login', 'Invalid credentials or deactivated account');
      res.status(401).json({ error: 'Wrong username or password.' });
      return;
    }
    const token = crypto.randomBytes(32).toString('base64url');
    state.sessions.set(token, {
      token,
      userId: user.id,
      expiresAt: Date.now() + 24 * 3600 * 1000,
    });
    addAudit(user.id, 'Logged in', `${user.role} (${user.dept})`);
    res.json({ token, data: buildBootstrap(user) });
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const token = req.headers.authorization?.slice(7).trim();
    if (token) state.sessions.delete(token);
    addAudit(me.id, 'Logged out');
    res.json({ ok: true });
  });

  app.get('/api/bootstrap', requireAuth, (_req, res) => {
    const me = res.locals.user as StoredUser;
    res.json(buildBootstrap(me));
  });

  app.post('/api/auth/change-password', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Use at least 8 characters for the new password.' });
      return;
    }
    if (!me.must) {
      if (!currentPassword || !verifyPassword(currentPassword, me.salt, me.passHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
    }
    const newSalt = crypto.randomBytes(16).toString('hex');
    me.salt = newSalt;
    me.passHash = hashPassword(newPassword, newSalt);
    me.must = false;
    addAudit(me.id, 'Password changed');
    res.json(buildBootstrap(me));
  });

  // Shifts / Time clock
  app.post('/api/shifts/punch', requireAuth, (_req, res) => {
    const me = res.locals.user as StoredUser;
    const open = state.shifts.find((s) => s.user === me.id && !s.out);
    if (open) {
      open.out = Date.now();
      addAudit(me.id, 'Time out', `${formatEtClock(open.out)} ${formatEtZone(open.out)}`);
    } else {
      const start = Date.now();
      state.shifts.push({ id: generateId('sh'), user: me.id, in: start });
      addAudit(me.id, 'Time in', `${formatEtClock(start)} ${formatEtZone(start)}`);
    }
    res.json(buildBootstrap(me));
  });

  // EoD Reports
  app.post('/api/eods', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const text = String(req.body?.text ?? '').trim();
    const editId = req.body?.id ? String(req.body.id) : null;
    if (!text || text.startsWith('SAMPLE')) {
      res.status(400).json({ error: 'Generate or write a real report before saving.' });
      return;
    }
    if (editId) {
      const target = state.eods.find((e) => e.id === editId && e.user === me.id);
      if (!target) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }
      target.text = text.slice(0, 8000);
      target.updatedAt = Date.now();
      addAudit(me.id, 'EoD edited', target.date);
    } else {
      const d = formatEtDay(Date.now());
      state.eods.push({
        id: generateId('eod'),
        user: me.id,
        date: d,
        text: text.slice(0, 8000),
        createdAt: Date.now(),
      });
      addAudit(me.id, 'EoD saved', d);
    }
    res.json(buildBootstrap(me));
  });

  app.delete('/api/eods/:id', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const idx = state.eods.findIndex((e) => e.id === req.params.id && e.user === me.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const [removed] = state.eods.splice(idx, 1);
    addAudit(me.id, 'EoD deleted', removed.date);
    res.json(buildBootstrap(me));
  });

  // Daily Metrics
  app.post('/api/metrics', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const plat = String(req.body?.plat ?? '').trim().slice(0, 120);
    const cat = String(req.body?.cat ?? '').trim().slice(0, 180);
    const n = Math.floor(Number(req.body?.n));
    const info = String(req.body?.info ?? '').trim().slice(0, 260);
    const note = String(req.body?.note ?? '').trim().slice(0, 200);
    const date = String(req.body?.date ?? formatEtDay(Date.now())).trim();

    if (!plat || !cat || !(n >= 1 && n <= 100000)) {
      res.status(400).json({ error: 'Enter a platform, category, and a valid count (1+).' });
      return;
    }
    state.metrics.push({
      id: generateId('met'),
      user: me.id,
      date,
      plat,
      cat,
      n,
      info,
      note,
    });
    addAudit(me.id, 'Metric added', `${cat} x${n}`);
    res.json(buildBootstrap(me));
  });

  app.patch('/api/metrics/:id', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const entry = state.metrics.find((m) => m.id === req.params.id && m.user === me.id);
    if (!entry) {
      res.status(404).json({ error: 'Metric entry not found.' });
      return;
    }
    const cat = String(req.body?.cat ?? entry.cat).trim().slice(0, 180);
    const n = Math.floor(Number(req.body?.n ?? entry.n));
    const info = String(req.body?.info ?? entry.info).trim().slice(0, 260);
    const note = String(req.body?.note ?? entry.note).trim().slice(0, 200);
    if (!cat || !(n >= 1 && n <= 100000)) {
      res.status(400).json({ error: 'Enter a category and count of 1 or more.' });
      return;
    }
    entry.cat = cat;
    entry.n = n;
    entry.info = info;
    entry.note = note;
    addAudit(me.id, 'Metric edited', `${cat} x${n}`);
    res.json(buildBootstrap(me));
  });

  app.delete('/api/metrics/:id', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const idx = state.metrics.findIndex((m) => m.id === req.params.id && m.user === me.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Metric entry not found.' });
      return;
    }
    const [removed] = state.metrics.splice(idx, 1);
    addAudit(me.id, 'Metric removed', removed.cat);
    res.json(buildBootstrap(me));
  });

  app.post('/api/metrics/undo-last', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const targetDate = String(req.body?.date ?? formatEtDay(Date.now()));
    const mine = state.metrics.filter((m) => m.user === me.id && m.date === targetDate);
    const last = mine[mine.length - 1];
    if (!last) {
      res.status(400).json({ error: 'You have no entries for that date.' });
      return;
    }
    state.metrics = state.metrics.filter((m) =>
      last.batch ? !(m.batch === last.batch && m.user === me.id) : m.id !== last.id
    );
    addAudit(me.id, 'Metric batch removed', last.cat);
    res.json(buildBootstrap(me));
  });

  // Requests & Dual-Approval Workflow
  app.post('/api/requests', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const type = String(req.body?.type ?? '') as RequestType;
    const allowed: RequestType[] = [
      'Time correction',
      'Shift change',
      'Excuse lateness',
      'Appeal',
    ];
    if (!allowed.includes(type)) {
      res.status(400).json({ error: 'Invalid request type.' });
      return;
    }
    let date = String(req.body?.date ?? '').trim();
    let detail = String(req.body?.detail ?? '').trim().slice(0, 500);
    let shiftIn: number | undefined;
    let correctedOut: number | undefined;

    if (type === 'Time correction') {
      shiftIn = Number(req.body?.shift);
      correctedOut = Number(req.body?.out);
      const existingShift = state.shifts.find((s) => s.user === me.id && s.in === shiftIn);
      if (!existingShift) {
        res.status(400).json({ error: 'Select one of your recorded shifts.' });
        return;
      }
      if (
        !Number.isFinite(correctedOut) ||
        !(correctedOut > shiftIn && correctedOut <= Date.now() && correctedOut - shiftIn < 576e5)
      ) {
        res.status(400).json({
          error: 'Time out must be after time in, within 16 hours, and not in the future.',
        });
        return;
      }
      date = formatEtDay(shiftIn);
      detail = `${detail} (time out ${formatEtClock(correctedOut)} ${formatEtZone(correctedOut)})`;
    }

    if (!date || !detail) {
      res.status(400).json({ error: 'Add a date and reason for this request.' });
      return;
    }

    const newReq: PortalRequest = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      user: me.id,
      type,
      date,
      detail,
      status: 'Pending',
      ok: {},
      shift: shiftIn,
      out: correctedOut,
      createdAt: Date.now(),
    };
    state.reqs.push(newReq);
    addAudit(me.id, 'Request sent', `${type} (${date})`);
    res.json(buildBootstrap(me));
  });

  app.post('/api/requests/:id/decide', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    if (me.role === 'intern') {
      res.status(403).json({ error: 'Only department heads and admins can decide requests.' });
      return;
    }
    const reqId = Number(req.params.id);
    const approve = Boolean(req.body?.approve);
    const target = state.reqs.find((r) => r.id === reqId);
    if (!target) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (target.user === me.id) {
      res.status(403).json({ error: 'You cannot approve or decline your own request.' });
      return;
    }
    if (!getTeamIds(me).has(target.user)) {
      res.status(403).json({ error: 'Outside your department scope.' });
      return;
    }
    if (target.status !== 'Pending') {
      res.status(400).json({ error: 'This request has already been finalized.' });
      return;
    }

    if (!approve) {
      target.status = 'Declined';
      target.decidedBy = me.id;
      target.decidedAt = Date.now();
    } else {
      target.ok[me.role] = true;
      const needsDual = target.type === 'Shift change';
      if (!needsDual || (target.ok.head && target.ok.admin)) {
        target.status = 'Approved';
        target.decidedBy = me.id;
        target.decidedAt = Date.now();
        if (target.type === 'Time correction' && target.shift && target.out) {
          const shift = state.shifts.find((s) => s.user === target.user && s.in === target.shift);
          if (shift) {
            shift.out = target.out;
          }
        }
      }
    }
    addAudit(
      me.id,
      approve ? 'Request approved' : 'Request declined',
      `${target.user} ${target.type} (${target.status})`
    );
    res.json(buildBootstrap(me));
  });

  // Accounts Management
  app.post('/api/accounts', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    if (me.role === 'intern') {
      res.status(403).json({ error: 'Insufficient permissions.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim().slice(0, 120);
    const id = String(req.body?.id ?? '').trim().toLowerCase();
    const role = String(req.body?.role ?? 'intern') as UserRole;
    const dept =
      me.role === 'head'
        ? me.dept
        : String(req.body?.dept ?? '').trim().slice(0, 80) || 'General';
    const reqHours = Math.max(1, Math.min(2000, Math.floor(Number(req.body?.req) || state.policy.defaultRequiredHours)));
    const password = String(req.body?.password ?? '');

    if (me.role === 'head' && role !== 'intern') {
      res.status(403).json({ error: 'Department heads can only create intern accounts.' });
      return;
    }
    if (!['intern', 'head', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    if (!name || !/^[a-z0-9._-]{3,32}$/.test(id) || password.length < 8) {
      res.status(400).json({
        error: 'Provide a full name, username (3+ lowercase letters/numbers), and 8+ character password.',
      });
      return;
    }
    if (state.users.some((u) => u.id === id)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }
    const user = makeUser(id, name, password, role, dept, reqHours);
    user.must = true;
    state.users.push(user);
    addAudit(me.id, 'Account created', `${id} as ${role} (${dept})`);
    res.json({ createdPassword: password, createdUser: id, data: buildBootstrap(me) });
  });

  app.post('/api/accounts/:id/toggle', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    if (me.role === 'intern') {
      res.status(403).json({ error: 'Insufficient permissions.' });
      return;
    }
    const targetId = req.params.id;
    if (targetId === me.id) {
      res.status(400).json({ error: 'You cannot deactivate your own account.' });
      return;
    }
    const target = state.users.find((u) => u.id === targetId);
    if (!target || !getTeamIds(me).has(target.id)) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    target.off = !target.off;
    if (target.off) {
      for (const [k, s] of state.sessions.entries()) {
        if (s.userId === target.id) state.sessions.delete(k);
      }
    }
    addAudit(me.id, target.off ? 'Deactivated' : 'Reactivated', target.id);
    res.json(buildBootstrap(me));
  });

  app.post('/api/accounts/:id/reset-password', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    if (me.role === 'intern') {
      res.status(403).json({ error: 'Insufficient permissions.' });
      return;
    }
    const targetId = req.params.id;
    if (targetId === me.id) {
      res.status(400).json({ error: 'Use the Password tab to update your own password.' });
      return;
    }
    const target = state.users.find((u) => u.id === targetId);
    if (!target || !getTeamIds(me).has(target.id)) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const tempPassword = generatePassword(14);
    const salt = crypto.randomBytes(16).toString('hex');
    target.salt = salt;
    target.passHash = hashPassword(tempPassword, salt);
    target.must = true;
    for (const [k, s] of state.sessions.entries()) {
      if (s.userId === target.id) state.sessions.delete(k);
    }
    addAudit(me.id, 'Password reset', target.id);
    res.json({ tempPassword, userId: target.id, data: buildBootstrap(me) });
  });

  app.patch('/api/accounts/:id', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    if (me.role === 'intern') {
      res.status(403).json({ error: 'Insufficient permissions.' });
      return;
    }
    const target = state.users.find((u) => u.id === req.params.id);
    if (!target || !getTeamIds(me).has(target.id)) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const reqHours = Math.floor(Number(req.body?.req));
    if (Number.isFinite(reqHours) && reqHours >= 1 && reqHours <= 2000) {
      target.req = reqHours;
      addAudit(me.id, 'Required hours updated', `${target.id} -> ${reqHours}h`);
    }
    res.json(buildBootstrap(me));
  });

  // Policy Settings (Admin only — no API key UI)
  app.patch('/api/policy', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    if (me.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const b = req.body ?? {};
    if (typeof b.orgName === 'string' && b.orgName.trim()) {
      state.policy.orgName = b.orgName.trim().slice(0, 60);
    }
    if (Number.isFinite(Number(b.shiftStartHour))) {
      state.policy.shiftStartHour = Math.max(0, Math.min(23, Math.floor(Number(b.shiftStartHour))));
    }
    if (Number.isFinite(Number(b.shiftStartMinute))) {
      state.policy.shiftStartMinute = Math.max(0, Math.min(59, Math.floor(Number(b.shiftStartMinute))));
    }
    if (Number.isFinite(Number(b.graceMinutes))) {
      state.policy.graceMinutes = Math.max(0, Math.min(60, Math.floor(Number(b.graceMinutes))));
    }
    if (Number.isFinite(Number(b.ncnsMinutes))) {
      state.policy.ncnsMinutes = Math.max(5, Math.min(240, Math.floor(Number(b.ncnsMinutes))));
    }
    if (Number.isFinite(Number(b.rollingDays))) {
      state.policy.rollingDays = Math.max(7, Math.min(365, Math.floor(Number(b.rollingDays))));
    }
    if (Number.isFinite(Number(b.defaultRequiredHours))) {
      state.policy.defaultRequiredHours = Math.max(
        20,
        Math.min(2000, Math.floor(Number(b.defaultRequiredHours)))
      );
    }
    addAudit(me.id, 'Policy updated', `Start ${state.policy.shiftStartHour}:${String(state.policy.shiftStartMinute).padStart(2, '0')} ET, ${state.policy.graceMinutes}m grace`);
    res.json(buildBootstrap(me));
  });

  app.get('/api/export/workspace', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    if (me.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    addAudit(me.id, 'Workspace exported', 'JSON backup downloaded');
    res.json({
      exportedAt: new Date().toISOString(),
      policy: state.policy,
      users: state.users.map(toPublicUser),
      shifts: state.shifts,
      eods: state.eods,
      metrics: state.metrics,
      reqs: state.reqs,
      audit: state.audit,
    });
  });

  app.post('/api/audit/dtr-export', requireAuth, (req, res) => {
    const me = res.locals.user as StoredUser;
    const targetId = String(req.body?.userId ?? me.id);
    if (!getTeamIds(me).has(targetId)) {
      res.status(403).json({ error: 'Outside your department scope.' });
      return;
    }
    addAudit(me.id, 'DTR exported', targetId);
    res.json({ ok: true });
  });

  // Server-side Gemini AI Routes (Interactions API)
  app.post('/api/gemini/eod', requireAuth, async (req, res) => {
    const me = res.locals.user as StoredUser;
    const notes = String(req.body?.notes ?? '').trim();
    if (!notes) {
      res.status(400).json({ error: 'Write what you worked on first.' });
      return;
    }
    try {
      const bullets = await generateEodWithGemini(notes.slice(0, 6000));
      addAudit(me.id, 'EoD generated', 'via Gemini');
      res.json({ bullets });
    } catch (err) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/gemini/metrics', requireAuth, async (req, res) => {
    const me = res.locals.user as StoredUser;
    const notes = String(req.body?.notes ?? '').trim();
    const targetDate = String(req.body?.date ?? formatEtDay(Date.now())).trim();
    if (!notes) {
      res.status(400).json({ error: 'Describe your work first.' });
      return;
    }
    try {
      const items = await generateMetricsWithGemini(notes.slice(0, 6000));
      if (!items.length) {
        res.status(422).json({ error: 'No concrete tasks were detected in your notes.' });
        return;
      }
      const batch = Date.now();
      for (const x of items) {
        state.metrics.push({
          id: generateId('met'),
          user: me.id,
          date: targetDate,
          batch,
          plat: x.plat,
          cat: x.cat,
          n: x.n,
          info: x.info,
          note: '',
        });
      }
      addAudit(me.id, 'Metrics generated', `${items.length} rows via Gemini`);
      res.json({ added: items.length, data: buildBootstrap(me) });
    } catch (err) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/gemini/both', requireAuth, async (req, res) => {
    const me = res.locals.user as StoredUser;
    const notes = String(req.body?.notes ?? '').trim();
    const targetDate = String(req.body?.date ?? formatEtDay(Date.now())).trim();
    if (!notes) {
      res.status(400).json({ error: 'Write what you worked on first.' });
      return;
    }
    try {
      const [bullets, items] = await Promise.all([
        generateEodWithGemini(notes.slice(0, 6000)),
        generateMetricsWithGemini(notes.slice(0, 6000)),
      ]);
      const batch = Date.now();
      for (const x of items) {
        state.metrics.push({
          id: generateId('met'),
          user: me.id,
          date: targetDate,
          batch,
          plat: x.plat,
          cat: x.cat,
          n: x.n,
          info: x.info,
          note: '',
        });
      }
      addAudit(me.id, 'EoD & metrics generated', `${items.length} rows via Gemini`);
      res.json({ bullets, added: items.length, data: buildBootstrap(me) });
    } catch (err) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  // Catch unknown /api routes with JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // Serve a lightweight /@vite/client shim when running Vite in Express middleware mode
    // so CSS injection works cleanly without opening an HMR WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || !queryToInject) return url;
  return url.includes('?') ? url + '&' + queryToInject : url + '?' + queryToInject;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PILÌ Intern Portal listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
