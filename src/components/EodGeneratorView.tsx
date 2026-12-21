import { useState } from 'react';
import { Check, Copy, Pencil, Trash2 } from 'lucide-react';
import {
  type EodReport,
  type PortalUser,
  SAMPLE_NOTES,
  type ShiftRecord,
  buildShiftHeader,
  formatEtDay,
} from '../types/portal';

interface EodGeneratorViewProps {
  user: PortalUser;
  users: PortalUser[];
  shifts: ShiftRecord[];
  eods: EodReport[];
  geminiConfigured: boolean;
  onGenerateEod: (notes: string) => Promise<string>;
  onGenerateBoth: (notes: string, date: string) => Promise<{ bullets: string; added: number }>;
  onSaveEod: (text: string, editId?: string | null) => Promise<void>;
  onDeleteEod: (id: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const SAMPLE_OUTPUT =
  'SAMPLE (not a real report)\nLogged in at: [10:50 AM] EST - Logged out at: [6:22 PM] EST (7 Hours and 32 Minutes) Present\n\n✓ Created 3 packaging profiles for Aloha Laced.\n✓ Checked packaging on all 14 Aloha Laced products.\n✓ Compiled metrics for the IT intern team.';

export default function EodGeneratorView({
  user,
  users,
  shifts,
  eods,
  geminiConfigured,
  onGenerateEod,
  onGenerateBoth,
  onSaveEod,
  onDeleteEod,
  onNotify,
}: EodGeneratorViewProps) {
  const [notes, setNotes] = useState('');
  const [output, setOutput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [generating, setGenerating] = useState<'eod' | 'both' | null>(null);
  const [copied, setCopied] = useState(false);
  const [filterUser, setFilterUser] = useState('all');

  const latestShift = shifts
    .filter((s) => s.user === user.id)
    .slice()
    .sort((a, b) => b.in - a.in)[0];

  const handleGenerate = async () => {
    const trimmed = notes.trim();
    if (!trimmed) {
      onNotify('Write what you worked on first.', 'error');
      return;
    }
    const header = buildShiftHeader(latestShift);
    if (!header) {
      onNotify('Time in first on the Time clock so your report includes shift hours.', 'error');
      return;
    }
    setGenerating('eod');
    setEditingId(null);
    try {
      const bullets = await onGenerateEod(trimmed);
      setOutput(`${header}\n\n${bullets}`);
      onNotify('Report generated. Review every line before saving.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to generate report.', 'error');
    } finally {
      setGenerating(null);
    }
  };

  const handleGenerateBoth = async () => {
    const trimmed = notes.trim();
    if (!trimmed) {
      onNotify('Write what you worked on first.', 'error');
      return;
    }
    const header = buildShiftHeader(latestShift);
    if (!header) {
      onNotify('Time in first on the Time clock so your report includes shift hours.', 'error');
      return;
    }
    setGenerating('both');
    setEditingId(null);
    try {
      const res = await onGenerateBoth(trimmed, formatEtDay(Date.now()));
      setOutput(`${header}\n\n${res.bullets}`);
      onNotify(`Report ready and ${res.added} metric row(s) added to Daily metrics.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to generate report and metrics.', 'error');
    } finally {
      setGenerating(null);
    }
  };

  const handleSample = () => {
    setNotes(SAMPLE_NOTES);
    setOutput(SAMPLE_OUTPUT);
    setEditingId(null);
    onNotify('Sample report loaded. It is not saved.');
  };

  const handleSave = async () => {
    const text = output.trim();
    if (!text || text.startsWith('SAMPLE')) {
      onNotify('Generate or write a real report before saving.', 'error');
      return;
    }
    await onSaveEod(text, editingId);
    setEditingId(null);
    onNotify(editingId ? 'Report updated.' : 'Report saved.');
  };

  const handleCopy = async () => {
    if (!output.trim()) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Copy failed. Select the text and copy manually.', 'error');
    }
  };

  const visibleReports = eods
    .filter((e) => filterUser === 'all' || e.user === filterUser)
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt);

  const userNameMap = new Map(users.map((u) => [u.id, u.name]));

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        {/* Composer */}
        <div className="bg-surface border border-line rounded-lg p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-lg font-normal text-ink">Work notes</h2>
              <p className="text-xs text-ink-muted">
                Write rough notes with counts and merchant names. Only stated facts are included.
              </p>
            </div>
            {!geminiConfigured && (
              <span className="text-xs text-[#a16207] whitespace-nowrap shrink-0">
                Sample mode
              </span>
            )}
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. made 3 packaging profiles for Aloha Laced, checked packaging on all 14 products, compiled IT team metrics"
            className="flex-1 min-h-[190px] w-full p-3.5 bg-canvas/50 border border-line rounded-md text-sm text-ink placeholder:text-ink-muted/60 focus:border-clay resize-y"
          />

          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              type="button"
              disabled={generating !== null}
              onClick={() => void handleGenerate()}
              className="h-10 px-5 bg-clay hover:bg-clay-dark disabled:opacity-60 text-white text-sm font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              {generating === 'eod' ? 'Generating…' : 'Generate report'}
            </button>
            <button
              type="button"
              disabled={generating !== null}
              onClick={() => void handleGenerateBoth()}
              className="h-10 px-4 bg-ink hover:bg-ink/90 disabled:opacity-60 text-white text-sm font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              {generating === 'both' ? 'Running both…' : 'Report & metrics'}
            </button>
            <button
              type="button"
              disabled={generating !== null}
              onClick={handleSample}
              className="h-10 px-4 bg-surface hover:bg-clay-tint border border-line text-ink text-sm rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              Try sample
            </button>
          </div>
        </div>

        {/* Output Preview */}
        <div className="bg-surface border border-line rounded-lg p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-lg font-normal text-ink">
                {editingId ? 'Editing saved report' : 'Formatted report'}
              </h2>
              <p className="text-xs text-ink-muted">
                Check every line for accuracy before saving or pasting into Slack/Email.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setOutput('');
                }}
                className="text-xs text-clay hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel edit
              </button>
            )}
          </div>

          <textarea
            value={output}
            onChange={(e) => setOutput(e.target.value)}
            placeholder="Your formatted EoD report will appear here…"
            className="flex-1 min-h-[190px] w-full p-3.5 bg-canvas/50 border border-line rounded-md text-sm font-mono leading-relaxed text-ink placeholder:text-ink-muted/60 placeholder:font-sans focus:border-clay resize-y"
          />

          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              type="button"
              onClick={() => void handleSave()}
              className="h-10 px-5 bg-clay hover:bg-clay-dark text-white text-sm font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              {editingId ? 'Update report' : 'Save report'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!output.trim()}
              className="h-10 px-4 bg-surface hover:bg-clay-tint border border-line text-ink text-sm rounded-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-4 h-4 text-[#2d6a4f]" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Saved Reports Archive */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-line">
          <h2 className="text-lg font-normal text-ink">Saved reports</h2>
          {users.length > 1 && (
            <select
              aria-label="Filter by team member"
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
              className="h-9 px-3 bg-surface border border-line rounded-md text-xs text-ink"
            >
              <option value="all">All visible members</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="divide-y divide-line">
          {visibleReports.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-ink-muted">
              No saved reports yet. Generate or draft your first EoD above.
            </div>
          ) : (
            visibleReports.map((e) => (
              <div key={e.id} className="px-6 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="text-xs text-ink-muted">
                    <span className="text-ink font-medium text-sm">
                      {userNameMap.get(e.user) ?? e.user}
                    </span>
                    <span className="mx-1.5">·</span>
                    <span className="font-mono tabular-nums">{e.date}</span>
                    {e.updatedAt && (
                      <>
                        <span className="mx-1.5">·</span>
                        <span>Edited</span>
                      </>
                    )}
                  </div>
                  {e.user === user.id && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(e.id);
                          setOutput(e.text);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-xs text-clay hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteEod(e.id)}
                        className="text-xs text-[#9b2c2c] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
                <pre className="whitespace-pre-wrap font-mono text-xs text-ink bg-canvas/60 border border-line/70 rounded-md p-3.5 leading-relaxed">
                  {e.text}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
