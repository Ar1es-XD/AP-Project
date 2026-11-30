import React, { useState, useMemo } from 'react';
import { Broom, CheckCircle, Clock } from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { EmptyState, ErrorBanner, SkeletonGrid } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { formatRelativeTime } from '../lib/analytics';

export function HousekeepingPage() {
  const { hasRole } = useAuth();
  const { pushToast } = useToast();

  const canComplete = hasRole('HOUSEKEEPING', 'BED_MANAGER');

  const {
    data: tasksData,
    isLoading,
    error,
    refetch,
  } = usePolling(() => api.housekeeping.list(), 5000);

  const tasks = useMemo(() => (Array.isArray(tasksData) ? tasksData : []), [tasksData]);
  const [completingId, setCompletingId] = useState(null);

  const handleComplete = async (task) => {
    setCompletingId(task.task_id);
    try {
      await api.housekeeping.complete(task.task_id);
      pushToast({
        type: 'success',
        title: `Bed ${task.bed_number} sanitized`,
        message: `${task.ward_name} bed returned to AVAILABLE capacity.`,
      });
      await refetch();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Sanitization completion failed',
        message: err.message,
      });
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
            Environmental Services &amp; Bed Sanitization
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Pending disinfection tasks created automatically on patient discharge and bed transfer.
          </p>
        </div>

        <div className="font-mono-data text-xs px-3 py-1.5 rounded-lg bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] text-[var(--ink-body-warm)] w-fit">
          {tasks.length} {tasks.length === 1 ? 'bed' : 'beds'} awaiting turnaround
        </div>
      </div>

      {isLoading && !tasksData ? (
        <SkeletonGrid count={4} />
      ) : error && !tasksData ? (
        <ErrorBanner message={error.message} onRetry={refetch} />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={Broom}
          title="All beds sanitized and clear"
          description="When an occupied bed is discharged or transferred, its disinfection task appears here immediately."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tasks.map((task) => {
            const busy = completingId === task.task_id;
            return (
              <div
                key={task.task_id}
                className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-5 flex flex-col justify-between gap-4 shadow-[0_1px_2px_rgba(32,21,21,0.03)]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-mono-data text-base font-semibold text-[var(--ink)]">
                        {task.bed_number}
                      </div>
                      <div className="text-xs text-[var(--ink-body-warm)]">{task.ward_name}</div>
                    </div>
                    <Badge status={task.status} />
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-mono-data text-[var(--ink-muted)]">
                    <Clock size={14} />
                    <span>Queued {formatRelativeTime(task.created_at)}</span>
                  </div>

                  {task.notes && (
                    <p className="m-0 text-xs text-[var(--ink-body-warm)] bg-[var(--bg-canvas-soft)] border border-[var(--hairline-soft)] rounded-lg p-2.5 leading-relaxed">
                      {task.notes}
                    </p>
                  )}
                </div>

                {canComplete ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleComplete(task)}
                    className="btn-primary-orange w-full h-10 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle size={15} weight="bold" />
                    {busy ? 'Releasing bed...' : 'Mark Sanitized & Release Bed'}
                  </button>
                ) : (
                  <div className="text-[11px] font-mono-data text-[var(--ink-muted)] text-center py-2 bg-[var(--bg-canvas-soft)] rounded-lg border border-[var(--hairline)]">
                    Requires HOUSEKEEPING or BED_MANAGER role
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
