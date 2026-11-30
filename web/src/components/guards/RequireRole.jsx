import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldWarning, ArrowLeft, SignOut } from '@phosphor-icons/react';
import { useAuth, getDefaultRouteForRoles } from '../../context/AuthContext';

export function RequireRole({ allowedRoles, children }) {
  const { roles, hasRole, logout } = useAuth();
  const isAllowed = hasRole(...allowedRoles);

  if (!isAllowed) {
    const homeRoute = getDefaultRouteForRoles(roles);
    return (
      <div className="py-12 px-4">
        <div className="max-w-lg mx-auto bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-8 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] border border-[var(--status-critical-border)] mb-4">
            <ShieldWarning size={24} weight="regular" />
          </div>
          <h2 className="text-lg font-semibold text-[var(--ink)] tracking-tight m-0">
            Access restricted for your role
          </h2>
          <p className="text-sm text-[var(--ink-body-warm)] mt-2 mb-5 leading-relaxed">
            This clinical view requires one of the following permissions:{' '}
            <span className="font-mono-data text-xs font-medium text-[var(--ink)]">
              {allowedRoles.join(', ')}
            </span>
            . Your active session holds{' '}
            <span className="font-mono-data text-xs font-medium text-[var(--ink)]">
              {roles.length ? roles.join(', ') : 'NO_ROLE'}
            </span>
            .
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to={homeRoute}
              className="btn-ink-dark inline-flex items-center gap-2 px-4 py-2 text-sm no-underline"
            >
              <ArrowLeft size={16} />
              Go to authorized workspace
            </Link>
            <button
              type="button"
              onClick={logout}
              className="btn-outline-hairline inline-flex items-center gap-2 px-4 py-2 text-sm cursor-pointer"
            >
              <SignOut size={16} />
              Sign in with another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
