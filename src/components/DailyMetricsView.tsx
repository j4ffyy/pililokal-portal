import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Download, Trash2, Undo2 } from 'lucide-react';
import {
  type GeneratedMetricDraft,
  type MetricEntry,
  PLATFORMS,
  type PortalUser,
  SAMPLE_METRICS_DRAFT,
  SAMPLE_NOTES,
  csvCell,
  downloadCsv,
  formatEtDay,
  formatLongEtDate,
  inputDateToMdy,
  mdyToInputDate,
} from '../types/portal';

interface DailyMetricsViewProps {
  user: PortalUser;
  metrics: MetricEntry[];
  geminiConfigured: boolean;
  onGenerateMetrics: (notes: string, date: string) => Promise<number>;
  onAddMetric: (payload: {
    plat: string;
    cat: string;
    n: number;
    info: string;
    note: string;
    date: string;
  }) => Promise<void>;
  onEditMetric: (
    id: string,
    payload: { cat: string; n: number; info: string; note: string }
  ) => Promise<void>;
  onDeleteMetric: (id: string) => Promise<void>;
  onUndoLast: (date: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export default function DailyMetricsView({
  user,
  metrics,
  geminiConfigured,
  onGenerateMetrics,
  onAddMetric,
  onEditMetric,
  onDeleteMetric,
  onUndoLast,
  onNotify,
}: DailyMetricsViewProps) {
  const [selectedDate, setSelectedDate] = useState(formatEtDay(Date.now()));
  const [notes, setNotes] = useState('');
  const [sampleRows, setSampleRows] = useState<GeneratedMetricDraft[]>([]);
  const [busyAi, setBusyAi] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [plat, setPlat] = useState('Shopify');
  const [cat, setCat] = useState('');
  const [num, setNum] = useState(1);
  const [info, setInfo] = useState('');
  const [extra, setExtra] = useState('');
  const [copied, setCopied] = useState(false);
  const [draftEdits, setDraftEdits] = useState<Record<string, { cat: string; n: number; info: string }>>({});

  const dayRows = metrics.filter((m) => m.date === selectedDate);
  const combinedRows = [
    ...dayRows,
    ...sampleRows.map((r, i) => ({
      id: `sample_${i}`,
      user: user.id,
      date: selectedDate,
      plat: r.plat,
      cat: r.cat,
      n: r.n,
      info: r.info,
      note: '',
    })),
  ];

  const platformNames = [
    ...new Set([...Object.keys(PLATFORMS), ...combinedRows.map((r) => r.plat)]),
  ];
  const totalActivities = combinedRows.reduce((a, r) => a + r.n, 0);
  const totalNotes = combinedRows
    .map((r) => r.note)
    .filter(Boolean)
    .join('; ');
  const myRowsToday = dayRows.filter((r) => r.user === user.id);

  const handleGenerate = async () => {
    const trimmed = notes.trim();
    if (!trimmed) {
      onNotify('Describe your work first.', 'error');
      return;
    }
    setBusyAi(true);
    try {
      const added = await onGenerateMetrics(trimmed, selectedDate);
      setSampleRows([]);
      onNotify(`Added ${added} row(s) to the daily metrics sheet. Check every row.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to generate metrics.', 'error');
    } finally {
      setBusyAi(false);
    }
  };

  const handleSample = () => {
    setNotes(SAMPLE_NOTES);
    setSampleRows(SAMPLE_METRICS_DRAFT);
    onNotify('Sample rows shown in preview. They are not saved.');
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plat.trim() || !cat.trim() || num < 1) {
      onNotify('Enter a platform, category, and a count of 1 or more.', 'error');
      return;
    }
    await onAddMetric({
      plat: plat.trim(),
      cat: cat.trim(),
      n: Math.floor(num),
      info: info.trim(),
      note: extra.trim(),
      date: selectedDate,
    });
    setCat('');
    setNum(1);
    setInfo('');
    setExtra('');
    onNotify('Row added to the daily metrics sheet.');
  };

  const escHtml = (s: string) =>
    s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const handleCopySheet = async () => {
    if (sampleRows.length > 0) {
      onNotify('Clear the sample preview before copying to Google Sheets.', 'error');
      return;
    }
    const cell = (content: string, style = '', span = 1) =>
      `<td colspan="${span}" style="border:1px solid #333;padding:7px 8px;${style}">${content}</td>`;

    const htmlRows: string[] = [
      `<tr>${cell(`DAILY METRICS FOR IT – ${escHtml(formatLongEtDate(selectedDate))}`, 'background:#999;color:#000;font-weight:700;text-align:center;font-size:16px;', 3)}</tr>`,
      `<tr>${['Metric Category', 'Count', 'Details / Links / Notes'].map((h) => cell(h, 'background:#d6d6d6;color:#000;font-weight:700;text-align:center;font-size:13px;')).join('')}</tr>`,
    ];
    const plainLines: string[] = [
      `DAILY METRICS FOR IT – ${formatLongEtDate(selectedDate)}`,
      ['Metric Category', 'Count', 'Details / Links / Notes'].join('\t'),
    ];

    for (const p of platformNames) {
      htmlRows.push(`<tr>${cell(escHtml(p), 'background:#c4c4c4;color:#000;font-weight:700;text-align:center;font-size:13px;', 3)}</tr>`);
      plainLines.push(p);
      const cats = [
        ...new Set([...(PLATFORMS[p] || []), ...combinedRows.filter((r) => r.plat === p).map((r) => r.cat)]),
      ];
      for (const k of cats) {
        const m = combinedRows.filter((r) => r.plat === p && r.cat === k);
        const count = m.reduce((a, r) => a + r.n, 0);
        const details = m.map((r) => r.info).filter(Boolean);
        htmlRows.push(
          `<tr>${cell(`<b>${escHtml(k)}</b>`, 'font-size:13px;')}${cell(String(count), 'text-align:center;font-size:13px;')}${cell(details.map(escHtml).join('<br>'), 'font-size:12px;')}</tr>`
        );
        plainLines.push([k, String(count), details.join('; ')].join('\t'));
      }
    }

    htmlRows.push(
      `<tr>${cell('<b>Total IT Activities</b>', 'background:#f2f2f2;font-size:13px;')}${cell(`<b>${totalActivities}</b>`, 'background:#f2f2f2;text-align:center;font-size:13px;')}${cell(escHtml(totalNotes), 'background:#f2f2f2;font-size:13px;')}</tr>`
    );
    plainLines.push(['Total IT Activities', String(totalActivities), totalNotes].join('\t'));

    const html = `<table style="border-collapse:collapse;width:100%;background:#fff;color:#000;"><tbody>${htmlRows.join('')}</tbody></table>`;

    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plainLines.join('\n')], { type: 'text/plain' }),
        }),
      ]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      onNotify('Copied. Paste directly into Google Sheets.');
    } catch {
      onNotify('Copy failed. Select the table and copy manually.', 'error');
    }
  };

  const handleDownloadCsv = () => {
    const lines = [
      [`DAILY METRICS FOR IT – ${formatLongEtDate(selectedDate)}`, '', ''].map(csvCell).join(','),
      ['Platform', 'Metric Category', 'Count', 'Details / Links / Notes'].map(csvCell).join(','),
    ];
    for (const p of platformNames) {
      const cats = [
        ...new Set([...(PLATFORMS[p] || []), ...combinedRows.filter((r) => r.plat === p).map((r) => r.cat)]),
      ];
      for (const k of cats) {
        const matching = combinedRows.filter((r) => r.plat === p && r.cat === k);
        const count = matching.reduce((a, r) => a + r.n, 0);
        const details = matching.map((r) => r.info).filter(Boolean).join('; ');
        lines.push([p, k, count, details].map(csvCell).join(','));
      }
    }
    lines.push(['Total', 'Total IT Activities', totalActivities, totalNotes].map(csvCell).join(','));
    downloadCsv(`daily-metrics-${mdyToInputDate(selectedDate) || 'export'}.csv`, lines.join('\n'));
  };

  const getDraft = (row: MetricEntry) =>
    draftEdits[row.id] ?? { cat: row.cat, n: row.n, info: row.info };

  return (
    <div className="space-y-8">
      {/* AI Input Card */}
      <div className="bg-surface border border-line rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-3">
          <div>
            <h2 className="text-lg font-normal text-ink">What did you do?</h2>
            <p className="text-xs text-ink-muted">
              Describe your completed tasks with counts and merchant names to auto-categorize them.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-muted whitespace-nowrap shrink-0">
            <span>Sheet date (ET)</span>
            <input
              type="date"
              value={mdyToInputDate(selectedDate)}
              onChange={(e) => {
                const mdy = inputDateToMdy(e.target.value);
                if (mdy) {
                  setSelectedDate(mdy);
                  setSampleRows([]);
                }
              }}
              className="h-9 px-2.5 bg-surface border border-line rounded-md text-xs text-ink font-mono"
            />
          </label>
        </div>

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. onboarded 2 merchants with shipping profiles, imported 1 CSV for 18 SKUs, opened 1 GitHub PR"
          className="w-full min-h-[110px] p-3.5 bg-canvas/50 border border-line rounded-md text-sm text-ink placeholder:text-ink-muted/60 focus:border-clay resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAi}
              onClick={() => void handleGenerate()}
              className="h-10 px-5 bg-clay hover:bg-clay-dark disabled:opacity-60 text-white text-sm font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              {busyAi ? 'Building table…' : 'Generate table'}
            </button>
            <button
              type="button"
              onClick={handleSample}
              className="h-10 px-4 bg-surface hover:bg-clay-tint border border-line text-ink text-sm rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              Try sample
            </button>
            {sampleRows.length > 0 && (
              <button
                type="button"
                onClick={() => setSampleRows([])}
                className="h-10 px-3 text-xs text-[#9b2c2c] hover:underline cursor-pointer"
              >
                Clear sample
              </button>
            )}
          </div>
          {!geminiConfigured && (
            <span className="text-xs text-[#a16207]">Sample mode available</span>
          )}
        </div>

        {/* Collapsible manual entry */}
        <div className="mt-5 pt-4 border-t border-line">
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="text-xs font-medium text-clay flex items-center gap-1.5 cursor-pointer"
          >
            {showManual ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>Add a row manually</span>
          </button>

          {showManual && (
            <form onSubmit={(e) => void handleAddManual(e)} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <input
                    list="pili-plats"
                    value={plat}
                    onChange={(e) => setPlat(e.target.value)}
                    placeholder="Platform"
                    className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm"
                  />
                  <datalist id="pili-plats">
                    {Object.keys(PLATFORMS).map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
                <div className="sm:col-span-6">
                  <input
                    list="pili-cats"
                    value={cat}
                    onChange={(e) => setCat(e.target.value)}
                    placeholder="Metric category"
                    className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm"
                  />
                  <datalist id="pili-cats">
                    {(PLATFORMS[plat] || []).map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min={1}
                    value={num}
                    onChange={(e) => setNum(Number(e.target.value))}
                    aria-label="Count"
                    className="w-full h-10 px-3 bg-surface border border-line rounded-md text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  value={info}
                  onChange={(e) => setInfo(e.target.value)}
                  placeholder="Details or links, e.g. Aloha Laced – 14 products"
                  className="sm:col-span-6 h-10 px-3 bg-surface border border-line rounded-md text-sm"
                />
                <input
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  placeholder="Note for total row (optional)"
                  className="sm:col-span-4 h-10 px-3 bg-surface border border-line rounded-md text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 h-10 bg-clay hover:bg-clay-dark text-white text-sm font-medium rounded-md cursor-pointer"
                >
                  Add row
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Metrics Table (Uniform with portal UI) */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-line">
          <div>
            <h2 className="text-lg font-normal text-ink">
              Daily metrics · {formatLongEtDate(selectedDate)}
              {sampleRows.length > 0 && (
                <span className="ml-2 text-xs text-[#a16207]">(Sample preview)</span>
              )}
            </h2>
            <p className="text-xs text-ink-muted">
              {totalActivities} total activities · Copies formatted cleanly for Google Sheets.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopySheet()}
              className="h-9 px-3.5 text-xs font-medium bg-clay hover:bg-clay-dark text-white rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy for Sheets'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="h-9 px-3.5 text-xs font-medium bg-surface hover:bg-clay-tint border border-line text-ink rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => void onUndoLast(selectedDate)}
              className="h-9 px-3.5 text-xs font-medium bg-surface hover:bg-clay-tint border border-line text-ink rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo last</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted bg-canvas/60">
                <th className="text-left font-medium px-6 py-3 w-[44%]">Metric category</th>
                <th className="text-right font-medium px-4 py-3 w-[12%]">Count</th>
                <th className="text-left font-medium px-6 py-3">Details / Links / Notes</th>
              </tr>
            </thead>
            <tbody>
              {platformNames.map((p) => {
                const cats = [
                  ...new Set([
                    ...(PLATFORMS[p] || []),
                    ...combinedRows.filter((r) => r.plat === p).map((r) => r.cat),
                  ]),
                ];
                return (
                  <PlatformSection
                    key={p}
                    platform={p}
                    categories={cats}
                    rows={combinedRows}
                  />
                );
              })}
              <tr className="border-t border-line bg-canvas/80">
                <td className="px-6 py-3.5 font-medium text-ink">Total IT Activities</td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-clay">
                  {totalActivities}
                </td>
                <td className="px-6 py-3.5 text-xs text-ink-muted">
                  {totalNotes || '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit My Rows */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-line">
          <h2 className="text-lg font-normal text-ink">My entries on {selectedDate}</h2>
          <p className="text-xs text-ink-muted">Edit counts, category labels, or remove incorrect rows.</p>
        </div>

        <div className="divide-y divide-line">
          {myRowsToday.length === 0 ? (
            <div className="px-6 py-8 text-sm text-ink-muted text-center">
              You have no saved entries for {selectedDate}.
            </div>
          ) : (
            myRowsToday.map((r) => {
              const draft = getDraft(r);
              return (
                <div
                  key={r.id}
                  className="px-6 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center"
                >
                  <input
                    aria-label="Category"
                    value={draft.cat}
                    onChange={(e) =>
                      setDraftEdits((prev) => ({
                        ...prev,
                        [r.id]: { ...draft, cat: e.target.value },
                      }))
                    }
                    className="lg:col-span-4 h-9 px-2.5 bg-surface border border-line rounded-md text-xs"
                  />
                  <input
                    aria-label="Count"
                    type="number"
                    min={1}
                    value={draft.n}
                    onChange={(e) =>
                      setDraftEdits((prev) => ({
                        ...prev,
                        [r.id]: { ...draft, n: Math.max(1, Number(e.target.value)) },
                      }))
                    }
                    className="lg:col-span-1 h-9 px-2.5 bg-surface border border-line rounded-md text-xs font-mono tabular-nums"
                  />
                  <input
                    aria-label="Details"
                    value={draft.info}
                    onChange={(e) =>
                      setDraftEdits((prev) => ({
                        ...prev,
                        [r.id]: { ...draft, info: e.target.value },
                      }))
                    }
                    className="lg:col-span-5 h-9 px-2.5 bg-surface border border-line rounded-md text-xs"
                  />
                  <div className="lg:col-span-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onEditMetric(r.id, {
                          cat: draft.cat,
                          n: draft.n,
                          info: draft.info,
                          note: r.note,
                        }).then(() => onNotify('Entry saved.'))
                      }
                      className="h-9 px-3 bg-clay hover:bg-clay-dark text-white text-xs rounded-md cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      aria-label="Delete row"
                      onClick={() => void onDeleteMetric(r.id)}
                      className="h-9 w-9 flex items-center justify-center text-[#9b2c2c] border border-line hover:bg-[#fdf2f2] rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function PlatformSection({
  platform,
  categories,
  rows,
}: {
  platform: string;
  categories: string[];
  rows: MetricEntry[];
}) {
  return (
    <>
      <tr className="border-b border-line bg-clay-tint/70">
        <td colSpan={3} className="px-6 py-2 text-xs font-medium text-clay">
          {platform}
        </td>
      </tr>
      {categories.map((k) => {
        const m = rows.filter((r) => r.plat === platform && r.cat === k);
        const count = m.reduce((a, r) => a + r.n, 0);
        const details = m.map((r) => r.info).filter(Boolean);
        return (
          <tr
            key={`${platform}-${k}`}
            className="border-b border-line/70 hover:bg-canvas/50 transition-colors"
          >
            <td className="px-6 py-3 text-sm text-ink">{k}</td>
            <td
              className={`px-4 py-3 text-right font-mono text-sm tabular-nums ${
                count > 0 ? 'text-ink font-medium' : 'text-ink-muted/60'
              }`}
            >
              {count}
            </td>
            <td className="px-6 py-3 text-xs text-ink-muted leading-relaxed">
              {details.length > 0
                ? details.map((d, idx) => <div key={idx}>{d}</div>)
                : '—'}
            </td>
          </tr>
        );
      })}
    </>
  );
}
