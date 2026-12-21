import { useState } from 'react';
import {
  BarChart3,
  Clock,
  FileText,
  Inbox,
  KeyRound,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  TableProperties,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, setAuthToken } from './api';
import AccountsView from './components/AccountsView';
import AuditLogView from './components/AuditLogView';
import DailyMetricsView from './components/DailyMetricsView';
import EodGeneratorView from './components/EodGeneratorView';
import LoginView from './components/LoginView';
import PasswordView from './components/PasswordView';
import RequestsView from './components/RequestsView';
import SettingsView from './components/SettingsView';
import TeamMetricsView from './components/TeamMetricsView';
import TimeClockView from './components/TimeClockView';
import {
  type BootstrapPayload,
  type PortalPolicy,
  ROLE_TABS,
  type RequestType,
  type TabId,
  type UserRole,
} from './types/portal';

const TAB_ICON: Record<TabId, typeof Clock> = {
  'Time clock': Clock,
  'End of Day Statements': FileText,
  'Daily metrics': TableProperties,
  Requests: Inbox,
  'Team metrics': BarChart3,
  Accounts: Users,
  'Audit log': ScrollText,
  Settings: Settings,
  Password: KeyRound,
};

const TAB_SUBTITLE: Record<TabId, string> = {
  'Time clock': 'Live dual-timezone shift logging and Daily Time Record exports.',
  'End of Day Statements': 'Convert rough shift notes into verified, past-tense end-of-day reports.',
  'Daily metrics': 'Categorize daily activities into a Google Sheets-ready summary table.',
  Requests: 'Submit and review time corrections, shift changes, excuses, and appeals.',
  'Team metrics': 'Monitor intern hour progress, attendance points, and alerts.',
  Accounts: 'Provision accounts, manage required hours, and issue temporary passwords.',
  'Audit log': 'Review timestamped portal activity across your team.',
  Settings: 'Configure attendance policy rules and export workspace backups.',
  Password: 'Update your account password.',
};

export default function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [tab, setTab] = useState<TabId>('Time clock');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  const notify = (text: string, tone: 'info' | 'error' = 'info') => {
    setNotice({ text, tone });
  };

  const handleLogin = async (username: string, password: string) => {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiRequest<{ token: string; data: BootstrapPayload }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        }
      );
      setAuthToken(res.token);
      setData(res.data);
      setTab(res.data.user.must ? 'Password' : 'Time clock');
      setNotice(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors when clearing local session
    }
    setAuthToken(null);
    setData(null);
    setTab('Time clock');
    setNotice(null);
    setMobileMenuOpen(false);
  };

  const handlePunch = async () => {
    setActionBusy(true);
    try {
      const next = await apiRequest<BootstrapPayload>('/api/shifts/punch', { method: 'POST' });
      setData(next);
      const isNowOpen = next.shifts.some((s) => s.user === next.user.id && !s.out);
      notify(isNowOpen ? 'Timed in. Have a productive shift.' : 'Timed out. Shift recorded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to record punch.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAuditDtr = async (userId: string) => {
    try {
      await apiRequest('/api/audit/dtr-export', {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      notify('DTR CSV downloaded.');
    } catch {
      // Export already succeeded client-side
    }
  };

  const handleGenerateEod = async (notes: string): Promise<string> => {
    const res = await apiRequest<{ bullets: string }>('/api/gemini/eod', {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
    return res.bullets;
  };

  const handleGenerateMetrics = async (notes: string, date: string): Promise<number> => {
    const res = await apiRequest<{ added: number; data: BootstrapPayload }>(
      '/api/gemini/metrics',
      {
        method: 'POST',
        body: JSON.stringify({ notes, date }),
      }
    );
    setData(res.data);
    return res.added;
  };

  const handleGenerateBoth = async (
    notes: string,
    date: string
  ): Promise<{ bullets: string; added: number }> => {
    const res = await apiRequest<{ bullets: string; added: number; data: BootstrapPayload }>(
      '/api/gemini/both',
      {
        method: 'POST',
        body: JSON.stringify({ notes, date }),
      }
    );
    setData(res.data);
    return { bullets: res.bullets, added: res.added };
  };

  const handleSaveEod = async (text: string, editId?: string | null) => {
    const next = await apiRequest<BootstrapPayload>('/api/eods', {
      method: 'POST',
      body: JSON.stringify({ text, id: editId || undefined }),
    });
    setData(next);
  };

  const handleDeleteEod = async (id: string) => {
    try {
      const next = await apiRequest<BootstrapPayload>(`/api/eods/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setData(next);
      notify('Report deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete report.', 'error');
    }
  };

  const handleAddMetric = async (payload: {
    plat: string;
    cat: string;
    n: number;
    info: string;
    note: string;
    date: string;
  }) => {
    const next = await apiRequest<BootstrapPayload>('/api/metrics', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setData(next);
  };

  const handleEditMetric = async (
    id: string,
    payload: { cat: string; n: number; info: string; note: string }
  ) => {
    const next = await apiRequest<BootstrapPayload>(`/api/metrics/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setData(next);
  };

  const handleDeleteMetric = async (id: string) => {
    try {
      const next = await apiRequest<BootstrapPayload>(`/api/metrics/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setData(next);
      notify('Entry removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove entry.', 'error');
    }
  };

  const handleUndoMetric = async (date: string) => {
    try {
      const next = await apiRequest<BootstrapPayload>('/api/metrics/undo-last', {
        method: 'POST',
        body: JSON.stringify({ date }),
      });
      setData(next);
      notify('Last entry batch removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Nothing to undo for this date.', 'error');
    }
  };

  const handleSubmitRequest = async (payload: {
    type: RequestType;
    date?: string;
    detail: string;
    shift?: number;
    out?: number;
  }) => {
    const next = await apiRequest<BootstrapPayload>('/api/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setData(next);
  };

  const handleDecideRequest = async (id: number, approve: boolean) => {
    try {
      const next = await apiRequest<BootstrapPayload>(`/api/requests/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ approve }),
      });
      setData(next);
      notify(approve ? 'Request approval recorded.' : 'Request declined.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to process request.', 'error');
    }
  };

  const handleCreateAccount = async (payload: {
    name: string;
    id: string;
    role: UserRole;
    dept: string;
    req: number;
    password: string;
  }) => {
    const res = await apiRequest<{
      createdUser: string;
      createdPassword: string;
      data: BootstrapPayload;
    }>('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setData(res.data);
    return { createdUser: res.createdUser, createdPassword: res.createdPassword };
  };

  const handleToggleAccount = async (id: string) => {
    try {
      const next = await apiRequest<BootstrapPayload>(
        `/api/accounts/${encodeURIComponent(id)}/toggle`,
        { method: 'POST' }
      );
      setData(next);
      notify('Account status updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update account.', 'error');
    }
  };

  const handleResetPassword = async (id: string) => {
    const res = await apiRequest<{
      userId: string;
      tempPassword: string;
      data: BootstrapPayload;
    }>(`/api/accounts/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
    });
    setData(res.data);
    return { userId: res.userId, tempPassword: res.tempPassword };
  };

  const handleUpdateReqHours = async (id: string, req: number) => {
    try {
      const next = await apiRequest<BootstrapPayload>(`/api/accounts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ req }),
      });
      setData(next);
      notify('Required hours updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update required hours.', 'error');
    }
  };

  const handleSavePolicy = async (policy: PortalPolicy) => {
    const next = await apiRequest<BootstrapPayload>('/api/policy', {
      method: 'PATCH',
      body: JSON.stringify(policy),
    });
    setData(next);
  };

  const handleExportWorkspace = async () => {
    try {
      const backup = await apiRequest<Record<string, unknown>>('/api/export/workspace');
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pili-portal-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Workspace backup exported.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to export backup.', 'error');
    }
  };

  const handleChangePassword = async (currentPassword: string, newPassword: string) => {
    const next = await apiRequest<BootstrapPayload>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setData(next);
    if (tab === 'Password' && !next.user.must) {
      setTab('Time clock');
    }
  };

  if (!data) {
    return <LoginView onLogin={handleLogin} busy={authBusy} error={authError} />;
  }

  const allowedTabs = ROLE_TABS[data.user.role];
  const activeTab: TabId = data.user.must
    ? 'Password'
    : allowedTabs.includes(tab)
      ? tab
      : allowedTabs[0];
  const pendingCount = data.reqs.filter((r) => r.status === 'Pending').length;
  const userInitials = data.user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const selectTab = (t: TabId) => {
    setTab(t);
    setNotice(null);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-canvas flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-[264px] flex-none bg-surface border-r border-line flex-col justify-between sticky top-0 h-screen no-print">
        <div className="p-5">
          <div className="px-2 pb-6 mb-4 border-b border-line flex items-center gap-3">
            <img
              src="/brand/pili-logo.png"
              alt="PILÌ"
              referrerPolicy="no-referrer"
              className="w-9 h-9 object-contain mix-blend-multiply shrink-0"
            />
            <div className="min-w-0">
              <div className="text-lg font-light tracking-wider text-clay leading-none">
                {data.policy.orgName}
              </div>
              <div className="text-[11px] text-ink-muted mt-1 truncate">Intern portal</div>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="space-y-0.5">
            {allowedTabs.map((t) => {
              const Icon = TAB_ICON[t];
              const isActive = t === activeTab;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => selectTab(t)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-clay text-white font-medium'
                      : 'text-ink-muted hover:text-ink hover:bg-clay-tint'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t}</span>
                  </span>
                  {t === 'Requests' && pendingCount > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isActive ? 'text-white/90' : 'text-clay'
                      }`}
                    >
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-line">
          <div className="flex items-center gap-3 px-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-clay-tint text-clay text-xs font-medium flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <div className="text-sm text-ink truncate leading-tight">{data.user.name}</div>
              <div className="text-xs text-ink-muted truncate capitalize">
                {data.user.role} · {data.user.dept}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full h-9 px-3 text-xs text-ink-muted hover:text-ink hover:bg-clay-tint rounded-md flex items-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-ink/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-surface h-full flex flex-col justify-between p-5 border-r border-line">
            <div>
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-line">
                <span className="text-xl font-light tracking-wider text-clay">
                  {data.policy.orgName}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="h-9 w-9 flex items-center justify-center text-ink-muted hover:text-ink"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {allowedTabs.map((t) => {
                  const Icon = TAB_ICON[t];
                  const isActive = t === activeTab;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => selectTab(t)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm cursor-pointer ${
                        isActive
                          ? 'bg-clay text-white font-medium'
                          : 'text-ink-muted hover:bg-clay-tint hover:text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{t}</span>
                      </span>
                      {t === 'Requests' && pendingCount > 0 && (
                        <span className="text-xs font-mono tabular-nums">{pendingCount}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full h-10 px-3 text-sm text-ink-muted hover:text-ink border-t border-line flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-line px-4 sm:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden h-10 w-10 -ml-2 flex items-center justify-center text-ink-muted hover:text-ink"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-ink-muted truncate">
              <span>{data.policy.orgName}</span>
              <span className="mx-2">/</span>
              <span className="text-ink font-medium">{activeTab}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-ink-muted whitespace-nowrap">
              {data.user.name} · <span className="capitalize">{data.user.role}</span>
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-8 max-w-[1160px] w-full mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-light text-ink tracking-tight">
              {activeTab}
            </h1>
            <p className="text-sm text-ink-muted mt-1">{TAB_SUBTITLE[activeTab]}</p>
          </div>

          {notice && (
            <div
              role={notice.tone === 'error' ? 'alert' : 'status'}
              className={`mb-6 px-4 py-3 rounded-md border text-sm flex items-center justify-between gap-4 ${
                notice.tone === 'error'
                  ? 'bg-[#fdf2f2] border-[#f0d0d0] text-[#9b2c2c]'
                  : 'bg-clay-tint border-line text-ink'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="text-xs opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'Time clock' && (
            <TimeClockView
              user={data.user}
              shifts={data.shifts}
              reqs={data.reqs}
              policy={data.policy}
              onPunch={handlePunch}
              onAuditDtr={handleAuditDtr}
              busy={actionBusy}
            />
          )}

          {activeTab === 'End of Day Statements' && (
            <EodGeneratorView
              user={data.user}
              users={data.users}
              shifts={data.shifts}
              eods={data.eods}
              geminiConfigured={data.geminiConfigured}
              onGenerateEod={handleGenerateEod}
              onGenerateBoth={handleGenerateBoth}
              onSaveEod={handleSaveEod}
              onDeleteEod={handleDeleteEod}
              onNotify={notify}
            />
          )}

          {activeTab === 'Daily metrics' && (
            <DailyMetricsView
              user={data.user}
              metrics={data.metrics}
              geminiConfigured={data.geminiConfigured}
              onGenerateMetrics={handleGenerateMetrics}
              onAddMetric={handleAddMetric}
              onEditMetric={handleEditMetric}
              onDeleteMetric={handleDeleteMetric}
              onUndoLast={handleUndoMetric}
              onNotify={notify}
            />
          )}

          {activeTab === 'Requests' && (
            <RequestsView
              user={data.user}
              users={data.users}
              shifts={data.shifts}
              reqs={data.reqs}
              onSubmitRequest={handleSubmitRequest}
              onDecide={handleDecideRequest}
              onNotify={notify}
            />
          )}

          {activeTab === 'Team metrics' && (
            <TeamMetricsView
              users={data.users}
              shifts={data.shifts}
              reqs={data.reqs}
              eods={data.eods}
              policy={data.policy}
              onAuditDtr={handleAuditDtr}
            />
          )}

          {activeTab === 'Accounts' && (
            <AccountsView
              me={data.user}
              users={data.users}
              policy={data.policy}
              onCreateAccount={handleCreateAccount}
              onToggleAccount={handleToggleAccount}
              onResetPassword={handleResetPassword}
              onUpdateReqHours={handleUpdateReqHours}
              onNotify={notify}
            />
          )}

          {activeTab === 'Audit log' && <AuditLogView audit={data.audit} />}

          {activeTab === 'Settings' && (
            <SettingsView
              policy={data.policy}
              geminiConfigured={data.geminiConfigured}
              onSavePolicy={handleSavePolicy}
              onExportWorkspace={handleExportWorkspace}
              onNotify={notify}
            />
          )}

          {activeTab === 'Password' && (
            <PasswordView
              user={data.user}
              onChangePassword={handleChangePassword}
              onNotify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
}
