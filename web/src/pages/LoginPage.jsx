import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Hospital,
  LockKey,
  WarningCircle,
  ArrowRight,
  CheckCircle,
  Pulse,
  UserCircle,
} from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import {
  useAuth,
  SEEDED_ACCOUNTS,
  getDefaultRouteForRoles,
  canAccessRoute,
} from '../context/AuthContext';

export function LoginPage() {
  const { login, isAuthenticated, roles } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [health, setHealth] = useState(null);

  const resolveLandingRoute = (userRoles) => {
    if (returnTo && canAccessRoute(userRoles, returnTo)) {
      return returnTo;
    }
    return getDefaultRouteForRoles(userRoles);
  };

  useEffect(() => {
    if (isAuthenticated) {
      navigate(resolveLandingRoute(roles), { replace: true });
    }
  }, [isAuthenticated, navigate, returnTo, roles]);

  useEffect(() => {
    let active = true;
    api
      .health()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth({ status: 'offline' });
      });
    return () => {
      active = false;
    };
  }, []);

  const submitCredentials = async (targetEmail, targetPassword) => {
    setErrorState(null);
    setSubmitting(true);
    try {
      const signedInUser = await login(targetEmail, targetPassword);
      const nextRoute = resolveLandingRoute(signedInUser?.roles || []);
      navigate(nextRoute, { replace: true });
    } catch (err) {
      setErrorState({
        code: err.code || 'Auth_Error',
        status: err.status,
        message: err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    await submitCredentials(email.trim(), password);
  };

  const handleQuickFill = (account) => {
    setEmail(account.email);
    setPassword('Password123!');
    setErrorState(null);
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--ink)] grid grid-cols-1 lg:grid-cols-12">
      {/* Editorial Warm Panel with ElevenLabs Pastel Ambient Depth */}
      <section className="lg:col-span-6 relative overflow-hidden bg-[var(--bg-canvas-soft)] border-b lg:border-b-0 lg:border-r border-[var(--hairline)] p-5 sm:p-10 lg:p-14 xl:p-16 flex flex-col justify-between">
        {/* Ambient Pastel Orbs (strictly decorative) */}
        <div
          className="ambient-orb w-80 h-80 -top-20 -left-16 opacity-50"
          style={{ background: 'radial-gradient(circle, var(--orb-peach), transparent 70%)' }}
          aria-hidden="true"
        />
        <div
          className="ambient-orb w-96 h-96 bottom-[-6rem] right-[-4rem] opacity-55"
          style={{ background: 'radial-gradient(circle, var(--orb-mint), transparent 70%)' }}
          aria-hidden="true"
        />
        <div
          className="ambient-orb w-64 h-64 top-1/2 left-1/2 opacity-40"
          style={{ background: 'radial-gradient(circle, var(--orb-lavender), transparent 70%)' }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[var(--ink)] flex items-center justify-center relative shrink-0">
              <Hospital size={20} weight="bold" className="text-[#FFFEFB]" />
              <span
                className="w-2.5 h-2.5 rounded-full bg-[var(--accent-orange)] absolute -top-1 -right-1 ring-2 ring-[var(--bg-canvas-soft)]"
                aria-hidden="true"
              />
            </div>
            <span className="text-base font-semibold tracking-tight text-[var(--ink)]">
              MetroCare Operations
            </span>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--hairline)] text-xs font-mono-data text-[var(--ink-body-warm)]">
            <Pulse
              size={14}
              weight="bold"
              style={{
                color:
                  health?.status === 'ok'
                    ? 'var(--status-available-fg)'
                    : 'var(--status-warning-fg)',
              }}
            />
            {health?.status === 'ok'
              ? `API active · ${health.uptime_seconds}s`
              : health?.status === 'offline'
              ? 'API unreachable'
              : 'Checking API...'}
          </div>
        </div>

        <div className="relative z-10 my-6 sm:my-8 lg:my-0 max-w-lg">
          <h1 className="font-editorial text-3xl sm:text-4xl xl:text-5xl font-light tracking-[-0.025em] leading-[1.1] text-[var(--ink)] m-0">
            Hospital capacity and regional patient flow, coordinated in real time.
          </h1>
          <p className="mt-4 sm:mt-5 text-sm sm:text-[15px] text-[var(--ink-body-warm)] leading-relaxed max-w-[54ch]">
            Unified bed allocation with row-level locking, UHID patient intake, housekeeping
            turnaround tracking, and cross-facility strain monitoring.
          </p>
        </div>

        <div className="relative z-10 pt-4 sm:pt-6 border-t border-[var(--hairline-strong)]/60 flex flex-wrap items-center justify-between gap-2 sm:gap-4 text-xs text-[var(--ink-body-warm)]">
          <div className="flex items-center gap-2">
            <CheckCircle size={15} weight="fill" className="text-[var(--status-available-fg)] shrink-0" />
            <span>Tenant-scoped JWT &amp; Argon2id verification</span>
          </div>
          <span className="font-mono-data text-[var(--ink-muted)]">
            5-attempt lockout protection active
          </span>
        </div>
      </section>

      {/* Authentication Workspace */}
      <section className="lg:col-span-6 p-5 sm:p-10 lg:p-14 xl:p-16 flex items-center justify-center bg-[var(--bg-canvas)]">
        <div className="w-full max-w-[464px] space-y-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink)] m-0">
              Staff console sign in
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-body-warm)]">
              Enter your facility email and password to open your role workspace.
            </p>
          </div>

          {errorState && (
            <div
              role="alert"
              className="rounded-xl px-4 py-3 border flex items-start gap-3 text-sm"
              style={{
                backgroundColor: 'var(--status-critical-bg)',
                borderColor: 'var(--status-critical-border)',
                color: 'var(--status-critical-fg)',
              }}
            >
              <WarningCircle size={18} weight="fill" className="shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {errorState.status === 423 ? 'Account temporarily locked' : 'Sign in failed'}
                </div>
                <div className="text-xs leading-relaxed text-[var(--ink)]">{errorState.message}</div>
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_2px_10px_rgba(32,21,21,0.03)]"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-[var(--ink-soft)]"
              >
                Staff Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="bedmanager@metro.org"
                className="w-full h-11 px-3.5 text-base sm:text-sm bg-[var(--bg-canvas)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-[var(--ink-soft)]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter staff password"
                  className="w-full h-11 pl-3.5 pr-10 text-base sm:text-sm bg-[var(--bg-canvas)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
                />
                <LockKey
                  size={16}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary-orange w-full h-11 px-5 text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? 'Verifying credentials...' : 'Sign In to Console'}</span>
              <ArrowRight size={16} weight="bold" />
            </button>
          </form>

          {/* Seeded Staff Directory Quick-Fill (for seeded local/demo evaluation) */}
          <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-soft)]">
                Seeded Demo Accounts
              </span>
              <span className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                Password: Password123!
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SEEDED_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => handleQuickFill(acct)}
                  className="text-left px-3 py-2 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-strong)] border border-[var(--hairline)] transition-colors flex items-center gap-2.5 cursor-pointer"
                >
                  <UserCircle size={18} className="text-[var(--accent-orange)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)] truncate">
                      {acct.label}
                    </div>
                    <div className="text-[11px] font-mono-data text-[var(--ink-muted)] truncate">
                      {acct.email}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
