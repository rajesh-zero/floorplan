import React, { useEffect, useState } from 'react';
import { KeyRound, LogOut, ShieldCheck, Trash2, User, X } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { ApiTokenItem } from '../types/floor';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthSuccess }) => {
  const { user, allowRegistration, login, register, logout } = useAuth();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [accountTab, setAccountTab] = useState<'profile' | 'tokens'>('profile');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  const [tokens, setTokens] = useState<ApiTokenItem[]>([]);
  const [tokenName, setTokenName] = useState('');
  const [createdRawToken, setCreatedRawToken] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && user && accountTab === 'tokens') {
      api.listTokens().then((r) => setTokens(r.tokens)).catch(() => {});
    }
  }, [isOpen, user, accountTab]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      onAuthSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPwMsg(null);
    setBusy(true);
    try {
      await api.changePassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setPwMsg('Password updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenName.trim()) return;
    setError(null);
    try {
      const res = await api.createToken(tokenName.trim());
      setCreatedRawToken(res.token);
      setTokenName('');
      setTokens((prev) => [res.record, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create API key');
    }
  };

  const handleRevokeToken = async (id: number) => {
    try {
      await api.revokeToken(id);
      setTokens((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke key');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="blueprint-scroll max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {user ? 'Account Settings' : 'Sign in to Floorplan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!user ? (
          <div className="p-5">
            {allowRegistration && (
              <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setError(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-semibold ${
                    tab === 'login'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setError(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-semibold ${
                    tab === 'register'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {tab === 'register' && allowRegistration && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busy ? 'Please wait...' : tab === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">{user.name}</div>
                <div className="text-xs text-[var(--text-muted)]">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  onClose();
                }}
                className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
              <button
                type="button"
                onClick={() => setAccountTab('profile')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
                  accountTab === 'profile'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Security
              </button>
              <button
                type="button"
                onClick={() => setAccountTab('tokens')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold ${
                  accountTab === 'tokens'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" /> API Keys
              </button>
            </div>

            {accountTab === 'profile' ? (
              <form onSubmit={handlePasswordChange} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Current Password</label>
                  <input
                    type="password"
                    required
                    value={curPw}
                    onChange={(e) => setCurPw(e.target.value)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">New Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
                {error && <div className="text-xs text-red-500">{error}</div>}
                {pwMsg && <div className="text-xs text-emerald-600 dark:text-emerald-400">{pwMsg}</div>}
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Update Password
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <form onSubmit={handleCreateToken} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Key label (e.g. CLI export)"
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                    className="input-field flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Create
                  </button>
                </form>

                {createdRawToken && (
                  <div className="rounded-lg border border-emerald-400/50 bg-emerald-50 p-2.5 text-xs dark:bg-emerald-950/30">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                      Copy your new API key now:
                    </div>
                    <code className="mt-1 block break-all rounded bg-black/10 px-2 py-1 text-[11px]">
                      {createdRawToken}
                    </code>
                  </div>
                )}

                <div className="max-h-40 space-y-1.5 overflow-y-auto">
                  {tokens.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No active API keys.</p>
                  ) : (
                    tokens.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs"
                      >
                        <div>
                          <div className="font-medium text-[var(--text-primary)]">{t.name}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            Created {t.created_at?.slice(0, 10)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRevokeToken(t.id)}
                          className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                          title="Revoke key"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
