import React, { useState, useMemo } from 'react';
import {
  ClockCountdown,
  Plus,
  Bed as BedIcon,
  CheckCircle,
} from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState, ErrorBanner, SkeletonRows } from '../components/ui/EmptyState';
import { PatientPicker } from '../components/shared/PatientPicker';
import { useToast } from '../components/ui/Toast';
import { formatRelativeTime } from '../lib/analytics';

function priorityMeta(priorityNum) {
  if (priorityNum >= 3) return { label: 'EMERGENCY', status: 'EMERGENCY' };
  if (priorityNum === 2) return { label: 'URGENT', status: 'URGENT' };
  if (priorityNum === 1) return { label: 'ELEVATED', status: 'ELEVATED' };
  return { label: 'ROUTINE', status: 'ROUTINE' };
}

export function WaitlistPage() {
  const { hasRole } = useAuth();
  const { pushToast } = useToast();

  const canModify = hasRole('BED_MANAGER', 'NURSE', 'FRONT_DESK');

  const {
    data: waitlistData,
    isLoading,
    error,
    refetch,
  } = usePolling(() => api.waitlist.list(), 5000);

  const { data: bedsData, refetch: refetchBeds } = usePolling(() => api.beds.list(), 10000);

  const waitlist = useMemo(() => (Array.isArray(waitlistData) ? waitlistData : []), [waitlistData]);
  const beds = useMemo(() => (Array.isArray(bedsData) ? bedsData : []), [bedsData]);

  const availableBeds = useMemo(() => beds.filter((b) => b.status === 'AVAILABLE'), [beds]);
  const wards = useMemo(() => {
    const map = new Map();
    beds.forEach((b) => {
      if (!map.has(b.ward_id)) {
        map.set(b.ward_id, { ward_id: b.ward_id, ward_name: b.ward_name, ward_type: b.ward_type });
      }
    });
    return Array.from(map.values());
  }, [beds]);

  // Add waitlist drawer
  const [addOpen, setAddOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [preferredWardId, setPreferredWardId] = useState('');
  const [priority, setPriority] = useState(1);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState(null);

  // Assign bed drawer
  const [assignEntry, setAssignEntry] = useState(null);
  const [chosenBedId, setChosenBedId] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState(null);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    setSaving(true);
    setAddError(null);
    try {
      await api.waitlist.add({
        patientId: selectedPatient.patient_id,
        preferredWardId: preferredWardId || undefined,
        priority: Number(priority),
        notes: notes.trim() || undefined,
      });
      pushToast({
        type: 'success',
        title: 'Added to inpatient waitlist',
        message: `${selectedPatient.full_name} (${selectedPatient.uhid}) queued.`,
      });
      setAddOpen(false);
      setSelectedPatient(null);
      setPreferredWardId('');
      setPriority(1);
      setNotes('');
      await refetch();
    } catch (err) {
      setAddError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAssignBed = async (e) => {
    e.preventDefault();
    if (!assignEntry || !chosenBedId) return;
    setAssignBusy(true);
    setAssignError(null);
    try {
      await api.beds.admit(chosenBedId, {
        patientId: assignEntry.patient_id,
        notes: assignEntry.notes || 'Admitted from waitlist',
      });
      const target = availableBeds.find((b) => b.bed_id === chosenBedId);
      pushToast({
        type: 'success',
        title: `Admitted to ${target?.bed_number || 'bed'}`,
        message: `${assignEntry.full_name} allocated bed lock.`,
      });
      setAssignEntry(null);
      setChosenBedId('');
      await Promise.all([refetch(), refetchBeds()]);
    } catch (err) {
      setAssignError(err.message);
    } finally {
      setAssignBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
            Admission Waitlist
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Priority-ordered inpatient admission requests awaiting bed availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono-data text-xs px-3 py-1.5 rounded-lg bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] text-[var(--ink-body-warm)]">
            {availableBeds.length} available beds now
          </span>
          {canModify && (
            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setAddOpen(true);
              }}
              className="btn-primary-orange px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} weight="bold" />
              Queue Patient
            </button>
          )}
        </div>
      </div>

      {isLoading && !waitlistData ? (
        <SkeletonRows rows={5} />
      ) : error && !waitlistData ? (
        <ErrorBanner message={error.message} onRetry={refetch} />
      ) : waitlist.length === 0 ? (
        <EmptyState
          icon={ClockCountdown}
          title="No patients waiting for bed assignment"
          description="Patients queued when wards are saturated appear here sorted by priority and wait time."
          action={
            canModify && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="btn-outline-hairline px-4 py-2 text-xs cursor-pointer"
              >
                Add Waitlist Entry
              </button>
            )
          }
        />
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="responsive-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[var(--bg-surface-strong)] border-b border-[var(--hairline)] text-[11px] font-mono-data uppercase tracking-wider text-[var(--ink-muted)]">
                  <th className="py-2.5 px-4 font-semibold">Priority</th>
                  <th className="py-2.5 px-4 font-semibold">Patient</th>
                  <th className="py-2.5 px-4 font-semibold">UHID</th>
                  <th className="py-2.5 px-4 font-semibold">Wait Duration</th>
                  <th className="py-2.5 px-4 font-semibold">Notes</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Allocation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {waitlist.map((entry) => {
                  const meta = priorityMeta(entry.priority);
                  return (
                    <tr
                      key={entry.waitlist_id}
                      className="hover:bg-[var(--bg-canvas-soft)]/60 transition-colors"
                    >
                      <td data-label="Priority" className="py-3 px-4 whitespace-nowrap">
                        <Badge status={meta.status} label={`${meta.label} (${entry.priority})`} />
                      </td>
                      <td data-label="Patient" className="py-3 px-4 font-medium text-[var(--ink)]">
                        {entry.full_name}
                      </td>
                      <td
                        data-label="UHID"
                        className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)]"
                      >
                        {entry.uhid}
                      </td>
                      <td
                        data-label="Wait Duration"
                        className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)]"
                      >
                        {formatRelativeTime(entry.requested_at)}
                      </td>
                      <td
                        data-label="Notes"
                        className="py-3 px-4 text-xs text-[var(--ink-body-warm)] md:max-w-[140px] xl:max-w-xs truncate"
                      >
                        {entry.notes || '—'}
                      </td>
                      <td className="cell-actions py-3 px-4 text-right whitespace-nowrap">
                        {canModify ? (
                          <button
                            type="button"
                            disabled={availableBeds.length === 0}
                            onClick={() => {
                              setAssignError(null);
                              setChosenBedId(availableBeds[0]?.bed_id || '');
                              setAssignEntry(entry);
                            }}
                            className="btn-ink-dark px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                          >
                            <BedIcon size={14} />
                            Assign Bed
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--ink-muted)]">View only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add to Waitlist Drawer */}
      <Sheet
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title="Queue Patient for Bed Waitlist"
        subtitle="Adds waiting inpatient request with priority weight"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          {addError && (
            <div
              role="alert"
              className="rounded-xl p-3 text-xs border"
              style={{
                backgroundColor: 'var(--status-critical-bg)',
                borderColor: 'var(--status-critical-border)',
                color: 'var(--ink)',
              }}
            >
              {addError}
            </div>
          )}

          <PatientPicker
            label="Patient"
            selectedPatient={selectedPatient}
            onSelect={setSelectedPatient}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="wl-priority"
                className="block text-xs font-semibold text-[var(--ink-soft)]"
              >
                Clinical Priority
              </label>
              <select
                id="wl-priority"
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value={0}>0 · Routine</option>
                <option value={1}>1 · Elevated</option>
                <option value={2}>2 · Urgent</option>
                <option value={3}>3 · Emergency / ICU</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="wl-ward"
                className="block text-xs font-semibold text-[var(--ink-soft)]"
              >
                Preferred Ward
              </label>
              <select
                id="wl-ward"
                value={preferredWardId}
                onChange={(e) => setPreferredWardId(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value="">Any suitable ward</option>
                {wards.map((w) => (
                  <option key={w.ward_id} value={w.ward_id}>
                    {w.ward_name} ({w.ward_type || 'Ward'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="wl-notes" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Clinical Notes (Optional)
            </label>
            <textarea
              id="wl-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Telemetry required, oxygen line, telemetry transfer..."
              className="w-full p-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !selectedPatient}
            className="btn-primary-orange w-full h-11 px-4 text-sm cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Submitting...' : 'Add to Waitlist'}
          </button>
        </form>
      </Sheet>

      {/* Assign Bed Drawer */}
      <Sheet
        isOpen={Boolean(assignEntry)}
        onClose={() => setAssignEntry(null)}
        title={`Admit ${assignEntry?.full_name || ''}`}
        subtitle={assignEntry?.uhid}
      >
        {assignEntry && (
          <form onSubmit={handleAssignBed} className="space-y-4">
            {assignError && (
              <div
                role="alert"
                className="rounded-xl p-3 text-xs border"
                style={{
                  backgroundColor: 'var(--status-critical-bg)',
                  borderColor: 'var(--status-critical-border)',
                  color: 'var(--ink)',
                }}
              >
                {assignError}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="assign-bed-select"
                className="block text-xs font-semibold text-[var(--ink-soft)]"
              >
                Select Available Bed ({availableBeds.length} ready)
              </label>
              <select
                id="assign-bed-select"
                required
                value={chosenBedId}
                onChange={(e) => setChosenBedId(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value="">Choose an available bed...</option>
                {availableBeds.map((b) => (
                  <option key={b.bed_id} value={b.bed_id}>
                    {b.bed_number} — {b.ward_name} ({b.ward_type || 'Ward'})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={assignBusy || !chosenBedId}
              className="btn-primary-orange w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle size={16} weight="bold" />
              {assignBusy ? 'Admitting patient...' : 'Confirm Bed Allocation'}
            </button>
          </form>
        )}
      </Sheet>
    </div>
  );
}
