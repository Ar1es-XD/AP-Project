import React, { useState, useMemo } from 'react';
import { Broom, CheckCircle, Clock, Sparkle } from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { EmptyState, ErrorBanner, SkeletonGrid } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { formatElapsedDuration, sanitizeClinicalNote } from '../lib/format';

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
  const [selectedUnit, setSelectedUnit] = useState('ALL');
  const [completingId, setCompletingId] = useState(null);
  const [clearedLog, setClearedLog] = useState([]);

  const units = useMemo(() => {
    const counts = new Map();
    tasks.forEach((t) => {
      counts.set(t.ward_name, (counts.get(t.ward_name) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (selectedUnit === 'ALL') return tasks;
    return tasks.filter((t) => t.ward_name === selectedUnit);
  }, [tasks, selectedUnit]);

  const stats = useMemo(() => {
    const transferCount = tasks.filter((t) =>
      String(t.notes || '')
        .toLowerCase()
        .includes('transfer')
    ).length;
    const oldestWait = tasks.length > 0 ? formatElapsedDuration(tasks[0].created_at) : '—';
    return {
      pending: tasks.length,
      transfers: transferCount,
      longestWait: oldestWait,
      units: units.length,
    };
  }, [tasks, units]);

  const handleComplete = async (task) => {
    setCompletingId(task.task_id);
    try {
      await api.housekeeping.complete(task.task_id);
      pushToast({
        type: 'success',
        title: `Bed ${task.bed_number} ready`,
        message: `${task.ward_name} room sanitized and marked ready for admission.`,
      });
      setClearedLog((prev) => [
        {
          id: task.task_id,
          bedNumber: task.bed_number,
          wardName: task.ward_name,
          clearedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev.slice(0, 7),
      ]);
      await refetch();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Sanitization update failed',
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
            Housekeeping &amp; Room Turnaround
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Rooms awaiting disinfection and clearance following patient discharge or ward transfer.
          </p>
        </div>
      </div>

      {/* Turnaround Summary Strip */}
      <div className="bg-[var(--hairline)] border border-[var(--hairline)] rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px">
        {[
          { label: 'Pending Clearance', value: stats.pending, tone: 'var(--status-warning-fg)' },
          { label: 'Post-Transfer', value: stats.transfers, tone: 'var(--ink)' },
          { label: 'Longest Wait', value: stats.longestWait, tone: 'var(--accent-orange)' },
          { label: 'Units Affected', value: stats.units, tone: 'var(--ink-body-warm)' },
        ].map((item) => (
          <div key={item.label} className="bg-[var(--bg-surface)] px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">{item.label}</div>
            <div className="mt-1 text-xl font-semibold font-mono-data" style={{ color: item.tone }}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Unit Filter Bar */}
      {units.length > 0 && (
        <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedUnit('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              selectedUnit === 'ALL'
                ? 'bg-[var(--ink-primary)] text-white border-[var(--ink-primary)]'
                : 'bg-[var(--bg-surface)] text-[var(--ink-body-warm)] border-[var(--hairline)] hover:text-[var(--ink)]'
            }`}
          >
            All Units ({tasks.length})
          </button>
          {units.map((u) => (
            <button
              key={u.name}
              type="button"
              onClick={() => setSelectedUnit(u.name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                selectedUnit === u.name
                  ? 'bg-[var(--ink-primary)] text-white border-[var(--ink-primary)]'
                  : 'bg-[var(--bg-surface)] text-[var(--ink-body-warm)] border-[var(--hairline)] hover:text-[var(--ink)]'
              }`}
            >
              {u.name}{' '}
              <span className="font-mono-data opacity-80">{u.count}</span>
            </button>
          ))}
        </div>
      )}

      {isLoading && !tasksData ? (
        <SkeletonGrid count={4} />
      ) : error && !tasksData ? (
        <ErrorBanner message={error.message} onRetry={refetch} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Turnaround Queue */}
          <div className="lg:col-span-8">
            {filteredTasks.length === 0 ? (
              <EmptyState
                icon={Broom}
                title="All rooms sanitized and clear"
                description="When an occupied bed is discharged or transferred, its cleaning request appears here immediately."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredTasks.map((task) => {
                  const busy = completingId === task.task_id;
                  const cleanNote = sanitizeClinicalNote(task.notes);
                  const waitMins = Math.floor(
                    Math.max(0, Date.now() - new Date(task.created_at).getTime()) / 60000
                  );
                  const overdue = waitMins >= 30;

                  return (
                    <div
                      key={task.task_id}
                      className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-5 flex flex-col justify-between gap-4 shadow-[0_1px_2px_rgba(32,21,21,0.03)]"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-mono-data text-base font-semibold text-[var(--ink)]">
                              {task.bed_number}
                            </div>
                            <div className="text-xs text-[var(--ink-body-warm)] mt-0.5">
                              {task.ward_name}
                            </div>
                          </div>
                          <Badge status={task.status} />
                        </div>

                        <div
                          className={`inline-flex items-center gap-1.5 text-xs font-mono-data px-2.5 py-1 rounded-md border ${
                            overdue
                              ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border-[var(--status-warning-border)]'
                              : 'bg-[var(--bg-canvas-soft)] text-[var(--ink-body-warm)] border-[var(--hairline-soft)]'
                          }`}
                        >
                          <Clock size={13} />
                          <span>Waiting {formatElapsedDuration(task.created_at)}</span>
                        </div>

                        {cleanNote && (
                          <p className="m-0 text-xs text-[var(--ink-body-warm)] bg-[var(--bg-canvas-soft)] border border-[var(--hairline-soft)] rounded-lg p-2.5 leading-relaxed">
                            {cleanNote}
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
                          {busy ? 'Clearing room...' : 'Mark Sanitized & Ready'}
                        </button>
                      ) : (
                        <div className="text-xs text-[var(--ink-muted)] text-center py-2 bg-[var(--bg-canvas-soft)] rounded-lg border border-[var(--hairline)]">
                          Restricted to Housekeeping or Bed Management staff
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Summary Rail */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(32,21,21,0.03)]">
              <div className="px-4 py-3 bg-[var(--bg-canvas-soft)] border-b border-[var(--hairline)]">
                <h3 className="m-0 text-xs font-semibold text-[var(--ink)]">
                  Pending by Care Unit
                </h3>
              </div>
              {units.length === 0 ? (
                <div className="p-4 text-xs text-[var(--ink-muted)]">
                  No units currently have rooms awaiting turnaround.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline-soft)]">
                  {units.map((u) => (
                    <button
                      key={u.name}
                      type="button"
                      onClick={() => setSelectedUnit(selectedUnit === u.name ? 'ALL' : u.name)}
                      className="w-full px-4 py-2.5 flex items-center justify-between text-xs bg-transparent hover:bg-[var(--bg-canvas-soft)] border-none cursor-pointer transition-colors text-left"
                    >
                      <span className="font-medium text-[var(--ink-soft)]">{u.name}</span>
                      <span className="font-mono-data font-semibold text-[var(--status-warning-fg)]">
                        {u.count} awaiting
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(32,21,21,0.03)]">
              <div className="px-4 py-3 bg-[var(--bg-canvas-soft)] border-b border-[var(--hairline)] flex items-center gap-2">
                <Sparkle size={14} className="text-[var(--status-available-fg)]" />
                <h3 className="m-0 text-xs font-semibold text-[var(--ink)]">
                  Cleared This Session
                </h3>
              </div>
              {clearedLog.length === 0 ? (
                <div className="p-4 text-xs text-[var(--ink-muted)] leading-relaxed">
                  Rooms you mark sanitized during this session will appear here as cleared.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline-soft)]">
                  {clearedLog.map((item) => (
                    <div key={`${item.id}-${item.clearedAt}`} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono-data font-semibold text-[var(--ink)]">
                          {item.bedNumber}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] truncate">
                          {item.wardName}
                        </div>
                      </div>
                      <span className="font-mono-data text-[11px] text-[var(--status-available-fg)]">
                        Ready · {item.clearedAt}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
