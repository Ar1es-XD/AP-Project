import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle, WarningCircle, Info, X } from '@phosphor-icons/react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ type = 'info', title, message, duration = 4500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-1), { id, type, title, message }]);
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast, dismiss }}>
      {children}
      <div
        className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:right-4 z-[60] flex flex-col gap-2.5 sm:w-full sm:max-w-sm pointer-events-none pb-[env(safe-area-inset-bottom)]"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const iconMap = {
            success: <CheckCircle size={18} weight="fill" className="text-[var(--status-available-fg)] shrink-0 mt-0.5" />,
            error: <WarningCircle size={18} weight="fill" className="text-[var(--status-critical-fg)] shrink-0 mt-0.5" />,
            info: <Info size={18} weight="fill" className="text-[var(--accent-orange)] shrink-0 mt-0.5" />,
          };
          return (
            <div
              key={toast.id}
              className="pointer-events-auto bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl px-4 py-3 shadow-[0_6px_20px_rgba(32,21,21,0.08)] flex items-start gap-3"
              role="status"
            >
              {iconMap[toast.type] || iconMap.info}
              <div className="flex-1 min-w-0">
                {toast.title && (
                  <p className="m-0 text-sm font-semibold text-[var(--ink)]">{toast.title}</p>
                )}
                {toast.message && (
                  <p className="m-0 mt-0.5 text-xs text-[var(--ink-body-warm)] leading-relaxed break-words">
                    {toast.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] rounded bg-transparent border-none cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
