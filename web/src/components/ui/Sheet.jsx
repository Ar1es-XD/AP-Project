import React, { useEffect } from 'react';
import { X } from '@phosphor-icons/react';

export function Sheet({ isOpen, onClose, title, subtitle, children, footer }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#201515]/30 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
    >
      <div
        className="sheet-panel-enter w-full sm:max-w-[490px] bg-[var(--bg-surface)] h-full flex flex-col border-l border-[var(--hairline)] shadow-[-8px_0_28px_rgba(32,21,21,0.1)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-[var(--hairline)] bg-[var(--bg-canvas)] flex items-start justify-between gap-3 sm:gap-4 shrink-0">
          <div className="min-w-0">
            <h3
              id="sheet-title"
              className="m-0 text-base font-semibold text-[var(--ink)] tracking-tight"
            >
              {title}
            </h3>
            {subtitle && (
              <p className="m-0 mt-0.5 text-xs font-mono-data text-[var(--ink-muted)] truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-surface-strong)] transition-colors cursor-pointer bg-transparent border-none shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-6 flex-1 overflow-y-auto overscroll-contain space-y-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>

        {footer && (
          <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-t border-[var(--hairline)] bg-[var(--bg-canvas-soft)] flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
