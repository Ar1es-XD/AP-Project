import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bed as BedIcon,
  MagnifyingGlass,
  ArrowsLeftRight,
  SignOut,
  CheckCircle,
  Broom,
  WarningCircle,
  ClockCountdown,
} from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState, ErrorBanner, SkeletonGrid } from '../components/ui/EmptyState';
import { PatientPicker } from '../components/shared/PatientPicker';
import { useToast } from '../components/ui/Toast';
import { formatRelativeTime, formatTimeRemaining } from '../lib/analytics';

const STATUS_FILTERS = ['ALL', 'AVAILABLE', 'OCCUPIED', 'CLEANING', 'RESERVED'];

export function BedsPage() {
  const { hasRole } = useAuth();
  const { pushToast } = useToast();

  const canAdmitOrDischarge = hasRole('BED_MANAGER', 'NURSE', 'FRONT_DESK');
  const canTransfer = hasRole('BED_MANAGER', 'NURSE');

  const { data: bedsData, isLoading, error, refetch } = usePolling(() => api.beds.list(), 5000);
  const beds = useMemo(() => (Array.isArray(bedsData) ? bedsData : []), [bedsData]);

  const [selectedWardId, setSelectedWardId] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Active drawer state
  const [activeBedId, setActiveBedId] = useState(null);
  const [drawerTab, setDrawerTab] = useState('ADMIT'); // ADMIT | DISCHARGE | TRANSFER
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [admissionNotes, setAdmissionNotes] = useState('');
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  const wards = useMemo(() => {
    const map = new Map();
    beds.forEach((b) => {
      if (!map.has(b.ward_id)) {
        map.set(b.ward_id, {
          ward_id: b.ward_id,
          ward_name: b.ward_name,
          ward_type: b.ward_type,
          floor: b.floor,
          total: 0,
          available: 0,
        });
      }
      const w = map.get(b.ward_id);
      w.total += 1;
      if (b.status === 'AVAILABLE') w.available += 1;
    });
    return Array.from(map.values());
  }, [beds]);

  const metrics = useMemo(() => {
    const total = beds.length;
    const available = beds.filter((b) => b.status === 'AVAILABLE').length;
    const occupied = beds.filter((b) => b.status === 'OCCUPIED').length;
    const cleaning = beds.filter((b) => b.status === 'CLEANING').length;
    const reserved = beds.filter((b) => b.status === 'RESERVED').length;
    const utilization = total > 0 ? Math.round((occupied / total) * 100) : 0;
    return { total, available, occupied, cleaning, reserved, utilization };
  }, [beds]);

  const filteredBeds = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return beds.filter((b) => {
      if (selectedWardId !== 'ALL' && b.ward_id !== selectedWardId) return false;
      if (selectedStatus !== 'ALL' && b.status !== selectedStatus) return false;
      if (q) {
        const hay = `${b.bed_number} ${b.ward_name} ${b.ward_type || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [beds, selectedWardId, selectedStatus, searchTerm]);

  const availableBeds = useMemo(
    () => beds.filter((b) => b.status === 'AVAILABLE'),
    [beds]
  );

  const activeBed = useMemo(
    () => beds.find((b) => b.bed_id === activeBedId) || null,
    [beds, activeBedId]
  );

  const openBedInspector = (bed) => {
    setActiveBedId(bed.bed_id);
    setActionError(null);
    setSelectedPatient(null);
    setAdmissionNotes('');
    setTransferNotes('');
    setTransferTargetId('');
    if (bed.status === 'AVAILABLE' || bed.status === 'RESERVED') {
      setDrawerTab('ADMIT');
    } else if (bed.status === 'OCCUPIED') {
      setDrawerTab('DISCHARGE');
    } else {
      setDrawerTab('INFO');
    }
  };

  const closeInspector = () => {
    setActiveBedId(null);
    setActionError(null);
  };

  const handleAdmit = async (e) => {
    e.preventDefault();
    if (!activeBed || !selectedPatient) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const res = await api.beds.admit(activeBed.bed_id, {
        patientId: selectedPatient.patient_id,
        notes: admissionNotes.trim() || undefined,
      });
      pushToast({
        type: 'success',
        title: `Admitted to ${activeBed.bed_number}`,
        message: `${selectedPatient.full_name} (${selectedPatient.uhid}) · Admission ${res.admissionId.slice(0, 8)}`,
      });
      await refetch();
      closeInspector();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDischarge = async () => {
    if (!activeBed) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await api.beds.discharge(activeBed.bed_id);
      pushToast({
        type: 'success',
        title: `Discharged from ${activeBed.bed_number}`,
        message: 'Bed transitioned to CLEANING and dispatched to housekeeping queue.',
      });
      await refetch();
      closeInspector();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!activeBed || !transferTargetId) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await api.beds.transfer(activeBed.bed_id, {
        newBedId: transferTargetId,
        notes: transferNotes.trim() || undefined,
      });
      const target = beds.find((b) => b.bed_id === transferTargetId);
      pushToast({
        type: 'success',
        title: 'Patient transferred',
        message: `Moved from ${activeBed.bed_number} to ${target?.bed_number || 'target bed'}.`,
      });
      await refetch();
      closeInspector();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Inline Header + Capacity Telemetry Ribbon */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
            Ward &amp; Bed Topology
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Real-time inpatient occupancy across facility wards with row-locked admission transitions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/waitlist"
            className="btn-outline-hairline px-3 py-2 text-xs inline-flex items-center gap-1.5 no-underline"
          >
            <ClockCountdown size={15} />
            View Waitlist
          </Link>
          {hasRole('HOUSEKEEPING', 'BED_MANAGER', 'HOSPITAL_ADMIN') && (
            <Link
              to="/housekeeping"
              className="btn-outline-hairline px-3 py-2 text-xs inline-flex items-center gap-1.5 no-underline"
            >
              <Broom size={15} />
              Housekeeping ({metrics.cleaning})
            </Link>
          )}
        </div>
      </div>

      {/* Horizontal Divided Telemetry Strip */}
      <div className="bg-[var(--hairline)] border border-[var(--hairline)] rounded-xl overflow-hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px">
        {[
          { label: 'Total Beds', value: metrics.total, tone: 'var(--ink)' },
          { label: 'Available', value: metrics.available, tone: 'var(--status-available-fg)' },
          { label: 'Occupied', value: metrics.occupied, tone: 'var(--status-critical-fg)' },
          { label: 'Reserved', value: metrics.reserved, tone: 'var(--status-reserved-fg)' },
          { label: 'Cleaning', value: metrics.cleaning, tone: 'var(--status-warning-fg)' },
          { label: 'Occupancy', value: `${metrics.utilization}%`, tone: 'var(--accent-orange)' },
        ].map((item) => (
          <div key={item.label} className="bg-[var(--bg-surface)] px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">{item.label}</div>
            <div
              className="mt-1 text-xl font-semibold font-mono-data"
              style={{ color: item.tone }}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedWardId('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              selectedWardId === 'ALL'
                ? 'bg-[var(--ink-primary)] text-white border-[var(--ink-primary)]'
                : 'bg-[var(--bg-surface)] text-[var(--ink-body-warm)] border-[var(--hairline)] hover:text-[var(--ink)]'
            }`}
          >
            All Wards ({beds.length})
          </button>
          {wards.map((w) => (
            <button
              key={w.ward_id}
              type="button"
              onClick={() => setSelectedWardId(w.ward_id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                selectedWardId === w.ward_id
                  ? 'bg-[var(--ink-primary)] text-white border-[var(--ink-primary)]'
                  : 'bg-[var(--bg-surface)] text-[var(--ink-body-warm)] border-[var(--hairline)] hover:text-[var(--ink)]'
              }`}
            >
              {w.ward_name}{' '}
              <span className="font-mono-data opacity-80">
                {w.available}/{w.total}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          <div className="flex flex-wrap items-center bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-lg p-0.5 max-w-full">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setSelectedStatus(st)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono-data font-medium border-none cursor-pointer transition-colors ${
                  selectedStatus === st
                    ? 'bg-[var(--accent-orange-tint)] text-[#C23D00] font-semibold'
                    : 'bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-48">
            <MagnifyingGlass
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter bed code..."
              aria-label="Filter bed code"
              className="w-full h-9 sm:h-8 pl-8 pr-3 text-base sm:text-xs bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Main Content */}
      {isLoading && !bedsData ? (
        <SkeletonGrid count={8} />
      ) : error && !bedsData ? (
        <ErrorBanner message={`Failed to load beds: ${error.message}`} onRetry={refetch} />
      ) : filteredBeds.length === 0 ? (
        <EmptyState
          icon={BedIcon}
          title="No beds match your active filters"
          description={
            beds.length === 0
              ? 'This facility does not have any beds provisioned yet.'
              : 'Adjust the ward tab, status chip, or bed search query to view matching beds.'
          }
          action={
            beds.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedWardId('ALL');
                  setSelectedStatus('ALL');
                  setSearchTerm('');
                }}
                className="btn-outline-hairline px-4 py-2 text-xs cursor-pointer"
              >
                Reset filters
              </button>
            ) : hasRole('HOSPITAL_ADMIN', 'BED_MANAGER') ? (
              <Link to="/admin" className="btn-primary-orange px-4 py-2 text-xs no-underline">
                Provision wards &amp; beds
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filteredBeds.map((bed) => {
            const reservedLeft =
              bed.status === 'RESERVED' && bed.reserved_until
                ? formatTimeRemaining(bed.reserved_until)
                : null;
            return (
              <button
                key={bed.bed_id}
                type="button"
                onClick={() => openBedInspector(bed)}
                className="text-left bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas)] border border-[var(--hairline)] hover:border-[var(--border-mute)] rounded-xl p-4 transition-all shadow-[0_1px_2px_rgba(32,21,21,0.03)] hover:shadow-[0_4px_12px_rgba(32,21,21,0.06)] flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="min-w-0">
                    <div className="font-mono-data text-sm font-semibold text-[var(--ink)]">
                      {bed.bed_number}
                    </div>
                    <div className="text-xs text-[var(--ink-body-warm)] mt-0.5">
                      {bed.ward_name}
                    </div>
                    {bed.status === 'OCCUPIED' && bed.patient_name && (
                      <div className="text-[11px] text-[var(--ink-muted)] mt-1 truncate">
                        {bed.patient_name}
                      </div>
                    )}
                  </div>
                  <Badge status={bed.status} />
                </div>

                <div className="pt-2.5 border-t border-[var(--hairline-soft)] flex items-center justify-between text-[11px] text-[var(--ink-muted)] w-full">
                  <span className="font-mono-data">
                    {bed.ward_type || 'Ward'}
                    {bed.floor ? ` · ${bed.floor}` : ''}
                  </span>
                  {reservedLeft ? (
                    <span className="font-mono-data font-medium text-[var(--status-reserved-fg)]">
                      {reservedLeft}
                    </span>
                  ) : (
                    <span className="font-mono-data">v{bed.row_version}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Slide-Over Bed Action Inspector */}
      <Sheet
        isOpen={Boolean(activeBed)}
        onClose={closeInspector}
        title={activeBed ? `Bed ${activeBed.bed_number}` : 'Bed Details'}
        subtitle={
          activeBed
            ? `${activeBed.ward_name}${activeBed.floor ? ` · ${activeBed.floor}` : ''} · Lock v${activeBed.row_version}`
            : ''
        }
      >
        {activeBed && (
          <div className="space-y-5">
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[var(--bg-canvas-soft)] border border-[var(--hairline)]">
              <div className="text-xs text-[var(--ink-body-warm)]">Current Bed State</div>
              <Badge status={activeBed.status} />
            </div>

            {actionError && (
              <div
                role="alert"
                className="rounded-xl px-4 py-3 text-xs border flex items-start gap-2.5"
                style={{
                  backgroundColor: 'var(--status-critical-bg)',
                  borderColor: 'var(--status-critical-border)',
                  color: 'var(--status-critical-fg)',
                }}
              >
                <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
                <span className="text-[var(--ink)] leading-relaxed">{actionError}</span>
              </div>
            )}

            {/* Case 1: AVAILABLE or RESERVED -> Admit Patient */}
            {(activeBed.status === 'AVAILABLE' || activeBed.status === 'RESERVED') && (
              canAdmitOrDischarge ? (
                <form onSubmit={handleAdmit} className="space-y-4">
                  <PatientPicker
                    label="Select Patient for Admission"
                    selectedPatient={selectedPatient}
                    onSelect={setSelectedPatient}
                  />

                  <div className="space-y-1.5">
                    <label
                      htmlFor="admit-notes"
                      className="block text-xs font-semibold text-[var(--ink-soft)]"
                    >
                      Clinical Admission Notes (Optional)
                    </label>
                    <textarea
                      id="admit-notes"
                      rows={3}
                      value={admissionNotes}
                      onChange={(e) => setAdmissionNotes(e.target.value)}
                      placeholder="Primary diagnosis, isolation instructions, or attending unit"
                      className="w-full p-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg resize-y"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={actionBusy || !selectedPatient}
                    className="btn-primary-orange w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle size={17} weight="bold" />
                    {actionBusy
                      ? 'Locking bed & admitting...'
                      : `Admit to ${activeBed.bed_number}`}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[var(--ink-body-warm)] bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-lg p-3.5">
                  Clinical admissions can only be performed by <strong>BED_MANAGER</strong>,{' '}
                  <strong>NURSE</strong>, or <strong>FRONT_DESK</strong> staff.
                </p>
              )
            )}

            {/* Case 2: OCCUPIED -> Discharge or Transfer */}
            {activeBed.status === 'OCCUPIED' && (
              <div className="space-y-5">
                {activeBed.patient_name && (
                  <div className="rounded-xl px-4 py-3 bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] space-y-1">
                    <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                      Current Inpatient Occupant
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--ink)]">
                        {activeBed.patient_name}
                      </span>
                      {activeBed.patient_uhid && (
                        <span className="font-mono-data text-xs text-[var(--ink-body-warm)]">
                          {activeBed.patient_uhid}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono-data text-[var(--ink-muted)]">
                      Admitted {formatRelativeTime(activeBed.admitted_at)}
                    </div>
                    {activeBed.admission_notes && (
                      <p className="m-0 pt-1 text-xs text-[var(--ink-body-warm)] leading-relaxed">
                        {activeBed.admission_notes}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 bg-[var(--bg-canvas-soft)] p-1 rounded-lg border border-[var(--hairline)]">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerTab('DISCHARGE');
                      setActionError(null);
                    }}
                    className={`py-1.5 rounded-md text-xs font-semibold border-none cursor-pointer transition-colors ${
                      drawerTab === 'DISCHARGE'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink)] shadow-xs'
                        : 'bg-transparent text-[var(--ink-muted)]'
                    }`}
                  >
                    Discharge Bed
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerTab('TRANSFER');
                      setActionError(null);
                    }}
                    className={`py-1.5 rounded-md text-xs font-semibold border-none cursor-pointer transition-colors ${
                      drawerTab === 'TRANSFER'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink)] shadow-xs'
                        : 'bg-transparent text-[var(--ink-muted)]'
                    }`}
                  >
                    Transfer Patient
                  </button>
                </div>

                {drawerTab === 'DISCHARGE' && (
                  <div className="space-y-4">
                    <p className="m-0 text-xs text-[var(--ink-body-warm)] leading-relaxed">
                      Discharging releases the active inpatient assignment, marks this admission
                      complete, and creates a pending sanitization task in the Housekeeping board.
                    </p>
                    {canAdmitOrDischarge ? (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleDischarge}
                        className="btn-primary-orange w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <SignOut size={16} weight="bold" />
                        {actionBusy ? 'Processing discharge...' : 'Confirm Patient Discharge'}
                      </button>
                    ) : (
                      <p className="text-xs text-[var(--ink-muted)]">
                        Requires BED_MANAGER, NURSE, or FRONT_DESK role.
                      </p>
                    )}
                  </div>
                )}

                {drawerTab === 'TRANSFER' && (
                  canTransfer ? (
                    <form onSubmit={handleTransfer} className="space-y-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="transfer-target-bed"
                          className="block text-xs font-semibold text-[var(--ink-soft)]"
                        >
                          Destination Available Bed
                        </label>
                        <select
                          id="transfer-target-bed"
                          required
                          value={transferTargetId}
                          onChange={(e) => setTransferTargetId(e.target.value)}
                          className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
                        >
                          <option value="">Select destination bed...</option>
                          {availableBeds
                            .filter((b) => b.bed_id !== activeBed.bed_id)
                            .map((b) => (
                              <option key={b.bed_id} value={b.bed_id}>
                                {b.bed_number} — {b.ward_name} ({b.ward_type || 'Ward'})
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="transfer-notes"
                          className="block text-xs font-semibold text-[var(--ink-soft)]"
                        >
                          Transfer Reason (Optional)
                        </label>
                        <input
                          id="transfer-notes"
                          type="text"
                          value={transferNotes}
                          onChange={(e) => setTransferNotes(e.target.value)}
                          placeholder="Step-down from ICU or ward isolation"
                          className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={actionBusy || !transferTargetId}
                        className="btn-ink-dark w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <ArrowsLeftRight size={16} />
                        {actionBusy ? 'Transferring...' : 'Execute Atomic Bed Transfer'}
                      </button>
                    </form>
                  ) : (
                    <p className="text-xs text-[var(--ink-body-warm)]">
                      In-hospital transfers require <strong>BED_MANAGER</strong> or{' '}
                      <strong>NURSE</strong> privileges.
                    </p>
                  )
                )}
              </div>
            )}

            {/* Case 3: CLEANING / MAINTENANCE */}
            {activeBed.status === 'CLEANING' && (
              <div className="space-y-4">
                <p className="m-0 text-xs text-[var(--ink-body-warm)] leading-relaxed">
                  Bed {activeBed.bed_number} is currently awaiting environmental disinfection before
                  returning to the available pool.
                </p>
                {hasRole('HOUSEKEEPING', 'BED_MANAGER', 'HOSPITAL_ADMIN') && (
                  <Link
                    to="/housekeeping"
                    className="btn-ink-dark w-full h-10 px-4 text-sm inline-flex items-center justify-center gap-2 no-underline"
                  >
                    <Broom size={16} />
                    Open Housekeeping Queue
                  </Link>
                )}
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
