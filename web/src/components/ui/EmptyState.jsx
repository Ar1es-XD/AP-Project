import React from 'react';
import { WarningCircle } from '@phosphor-icons/react';

export function ErrorBanner({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="bg-[var(--status-critical-bg)] border border-[var(--status-critical-border)] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[var(--status-critical-fg)]"
    >
      <span className="flex items-start sm:items-center gap-2.5 min-w-0 break-words">
        <WarningCircle size={18} weight="fill" className="shrink-0 mt-0.5 sm:mt-0" />
        <span className="text-[var(--ink)] sm:text-[var(--status-critical-fg)]">{message}</span>
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="btn-outline-hairline px-3 py-1.5 text-xs cursor-pointer self-start sm:self-auto shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl py-12 px-6 text-center">
      {Icon && (
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[var(--bg-surface)] border border-[var(--hairline)] text-[var(--ink-muted)] mb-3">
          <Icon size={22} weight="regular" />
        </div>
      )}
      <h3 className="m-0 text-sm font-semibold text-[var(--ink)]">{title}</h3>
      {description && (
        <p className="m-0 mt-1.5 text-xs text-[var(--ink-body-warm)] max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function SkeletonGrid({ count = 6 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="skeleton-bar h-4 w-20" />
            <div className="skeleton-bar h-5 w-20 rounded-full" />
          </div>
          <div className="skeleton-bar h-4 w-32" />
          <div className="skeleton-bar h-3 w-24" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl divide-y divide-[var(--hairline)] overflow-hidden">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="skeleton-bar h-4 w-20 sm:w-28 shrink-0" />
            <div className="skeleton-bar h-4 flex-1 max-w-[11rem]" />
          </div>
          <div className="skeleton-bar h-5 w-16 sm:w-20 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
}
