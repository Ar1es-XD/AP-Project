import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Hospital,
  LockKey,
  WarningCircle,
  ArrowRight,
  Bed,
  ClockCountdown,
  Broom,
  GlobeHemisphereEast,
  UserCircle,
  MapPin,
} from '@phosphor-icons/react';
import {
  useAuth,
  SEEDED_ACCOUNTS,
  getDefaultRouteForRoles,
  canAccessRoute,
} from '../context/AuthContext';

const WORKFLOW_MODULES = [
  {
    icon: Bed,
    title: 'Wards & Bed Board',
    detail: 'Live unit readiness, inpatient admissions, discharges & transfers',
  },
  {
    icon: ClockCountdown,
    title: 'Admission Waitlist',
    detail: 'Priority triage queue aligned directly with available ward beds',
  },
  {
    icon: Broom,
    title: 'Room Turnaround',
    detail: 'Environmental sanitization tracking from discharge to clean clearance',
  },
  {
    icon: GlobeHemisphereEast,
    title: 'Regional Referrals',
    detail: 'Inter-facility bed capacity view and coordinated urgent transfers',
  },
];

export function LoginPage() {
  const { login, isAuthenticated, roles } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState(null);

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
      {/* Editorial Warm Studio Left Panel */}
      <section className="lg:col-span-6 relative overflow-hidden bg-[var(--bg-canvas-soft)] border-b lg:border-b-0 lg:border-r border-[var(--hairline)] p-5 sm:p-10 lg:p-12 xl:p-14 flex flex-col justify-between gap-8">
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

        {/* Brand Masthead */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[var(--ink)] flex items-center justify-center relative shrink-0">
              <Hospital size={20} weight="bold" className="text-[#FFFEFB]" />
              <span
                className="w-2.5 h-2.5 rounded-full bg-[var(--accent-orange)] absolute -top-1 -right-1 ring-2 ring-[var(--bg-canvas-soft)]"
                aria-hidden="true"
              />
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight text-[var(--ink)] leading-tight">
                MetroCare Operations
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Inpatient Bed &amp; Referral Network
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface)]/90 border border-[var(--hairline)] text-xs font-medium text-[var(--ink-body-warm)]">
            <MapPin size={13} className="text-[var(--accent-orange)]" />
            Metro Metropolis
          </span>
        </div>

        {/* Editorial Thesis + Clinical Workflow Index */}
        <div className="relative z-10 space-y-6 max-w-xl">
          <div>
            <h1 className="font-editorial text-3xl sm:text-4xl xl:text-[42px] font-light tracking-[-0.025em] leading-[1.12] text-[var(--ink)] m-0">
              Hospital capacity and regional patient flow, coordinated in real time.
            </h1>
            <p className="mt-3.5 text-sm sm:text-[15px] text-[var(--ink-body-warm)] leading-relaxed max-w-[54ch]">
              Coordinate inpatient bed assignments, patient intake, room turnaround, and regional
              transfers from one clinical command console.
            </p>
          </div>

          {/* Hairline Operational Module Directory */}
          <div className="rounded-xl bg-[var(--bg-surface)]/88 backdrop-blur-sm border border-[var(--hairline)] divide-y divide-[var(--hairline-soft)] shadow-[0_2px_12px_rgba(32,21,21,0.03)]">
            {WORKFLOW_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.title} className="px-4 py-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] flex items-center justify-center shrink-0 mt-0.5 text-[var(--accent-orange)]">
                    <Icon size={16} weight="duotone" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)]">{mod.title}</div>
                    <div className="text-xs text-[var(--ink-body-warm)] leading-snug mt-0.5">
                      {mod.detail}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Network Campuses Footer */}
        <div className="relative z-10 pt-4 border-t border-[var(--hairline-strong)]/60 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-body-warm)]">
          <span className="font-medium text-[var(--ink-soft)]">MetroCare Health System</span>
          <span className="text-[var(--ink-muted)]">
            Metro Memorial Hospital · St. Jude Regional Healthcare
          </span>
        </div>
      </section>

      {/* Authentication Workspace */}
      <section className="lg:col-span-6 p-5 sm:p-10 lg:p-12 xl:p-14 flex items-center justify-center bg-[var(--bg-canvas)]">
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
              <span>{submitting ? 'Signing in...' : 'Sign In to Console'}</span>
              <ArrowRight size={16} weight="bold" />
            </button>
          </form>

          {/* Seeded Staff Directory Quick-Fill */}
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
