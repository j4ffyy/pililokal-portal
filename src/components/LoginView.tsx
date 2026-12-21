import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';

interface LoginViewProps {
  onLogin: (username: string, password: string) => Promise<void>;
  busy: boolean;
  error: string;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Intern',
    name: 'Maya Bautista',
    dept: 'IT Department',
    username: 'intern',
    pass: 'Intern@12345',
  },
  {
    label: 'Department Head',
    name: 'Diego Navarro',
    dept: 'IT Department',
    username: 'head',
    pass: 'Head@12345',
  },
  {
    label: 'Admin',
    name: 'Camille Soriano',
    dept: 'Management & HR',
    username: 'admin',
    pass: 'Admin@12345',
  },
];

export default function LoginView({ onLogin, busy, error }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLogin(username, password);
  };

  return (
    <div className="min-h-screen bg-canvas flex items-stretch">
      <div className="hidden lg:flex lg:w-[48%] bg-surface border-r border-line flex-col justify-between p-12">
        <div className="text-sm text-ink-muted tracking-wide">
          PILÌ · Intern Operations Workspace
        </div>

        <div className="flex flex-col items-center justify-center py-8">
          <img
            src="/brand/pili-logo.png"
            alt="PILÌ — One-stop shop for everything lokal"
            referrerPolicy="no-referrer"
            className="w-full max-w-[360px] h-auto object-contain mix-blend-multiply"
          />
        </div>

        <div className="flex items-center justify-between text-xs text-ink-muted border-t border-line pt-6">
          <span>New York (ET) · Manila (PH)</span>
          <span>11:00 AM ET standard shift</span>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="w-full max-w-[420px] mx-auto">
          <div className="lg:hidden mb-8 flex justify-center">
            <img
              src="/brand/pili-logo.png"
              alt="PILÌ logo"
              referrerPolicy="no-referrer"
              className="w-40 h-auto object-contain mix-blend-multiply"
            />
          </div>

          <h1 className="text-3xl font-light text-ink tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Access your time clock, end-of-day reports, daily metrics, and requests.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="login-username" className="block text-sm text-ink mb-1.5">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. intern"
                className="w-full h-11 px-3.5 bg-surface border border-line rounded-md text-sm text-ink placeholder:text-ink-muted/60 focus:border-clay"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm text-ink mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 pl-3.5 pr-11 bg-surface border border-line rounded-md text-sm text-ink placeholder:text-ink-muted/60 focus:border-clay"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-ink-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-[#9b2c2c] bg-[#fdf2f2] border border-[#f0d0d0] px-3.5 py-2.5 rounded-md">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 bg-clay hover:bg-clay-dark disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{busy ? 'Signing in…' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-10 pt-6 border-t border-line">
            <p className="text-xs text-ink-muted mb-3">Quick prototype sign-in</p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.username}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setUsername(acct.username);
                    setPassword(acct.pass);
                    void onLogin(acct.username, acct.pass);
                  }}
                  className="w-full text-left px-3.5 py-2.5 bg-surface hover:bg-clay-tint border border-line rounded-md transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm text-ink font-normal truncate">
                      {acct.label} · {acct.name}
                    </div>
                    <div className="text-xs text-ink-muted truncate">
                      {acct.dept} · <span className="font-mono">{acct.username}</span>
                    </div>
                  </div>
                  <span className="text-xs text-clay whitespace-nowrap shrink-0">Enter</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
