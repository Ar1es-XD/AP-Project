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
  ArrowRight,
  UserCheck,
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
import {
  formatElapsedDuration,
  formatEnumLabel,
  sanitizeClinicalNote,
} from '../lib/format';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'AVAILABLE', label: 'Ready' },
  { key: 'OCCUPIED', label: 'Occupied' },
  { key: 'CLEANING', label: 'Cleaning' },
  { key: 'RESERVED', label: 'Reserved' },
];

const PRIORITY_META = {
  2: { status: 'EMERGENCY', label: 'Emergency' },
  1: { status: 'ELEVATED', label: 'Elevated' },
  0: { status: 'ROUTINE', label: 'Routine' },
};

export function BedsPage() {
  const { hasRole } = useAuth();
  const { pushToast } = useToast();

  const canAdmitOrDischarge = hasRole('BED_MANAGER', 'NURSE', 'FRONT_DESK');
  const canTransfer = hasRole('BED_MANAGER', 'NURSE');
  const canViewHousekeeping = hasRole('HOUSEKEEPING', 'BED_MANAGER', 'HOSPITAL_ADMIN');

  const { data: bedsData, isLoading, error, refetch } = usePolling(() => api.beds.list(), 5000);
  const { data: waitlistData, refetch: refetchWaitlist } = usePolling(
    () => api.waitlist.list(),
    8000
  );
  const { data: housekeepingData, refetch: refetchHousekeeping } = usePolling(
    () => api.housekeeping.list(),
    8000,
    canViewHousekeeping
  );

  const beds = useMemo(() => (Array.isArray(bedsData) ? bedsData : []), [bedsData]);
  const waitlist = useMemo(() => (Array.isArray(waitlistData) ? waitlistData : []), [waitlistData]);
  const housekeepingTasks = useMemo(
    () => (Array.isArray(housekeepingData) ? housekeepingData : []),
    [housekeepingData]
  );

  const [selectedWardId, setSelectedWardId] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Slide-over drawer state
  const [activeBedId, setActiveBedId] = useState(null);
  const [drawerTab, setDrawerTab] = useState('DISCHARGE');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [admissionNotes, setAdmissionNotes] = useState('');
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  const bedsById = useMemo(() => {
    const map = {};
    beds.forEach((b) => {
      map[b.bed_id] = b.bed_number;
    });
    return map;
  }, [beds]);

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
          occupied: 0,
          cleaning: 0,
          reserved: 0,
        });
      }
      const w = map.get(b.ward_id);
      w.total += 1;
      if (b.status === 'AVAILABLE') w.available += 1;
      else if (b.status === 'OCCUPIED') w.occupied += 1;
      else if (b.status === 'CLEANING') w.cleaning += 1;
      else if (b.status === 'RESERVED') w.reserved += 1;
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
        const hay = [
          b.bed_number,
          b.ward_name,
          b.ward_type,
          b.patient_name,
          b.patient_uhid,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [beds, selectedWardId, selectedStatus, searchTerm]);

  const wardSections = useMemo(() => {
    const grouped = new Map();
    const wardMetaById = new Map(wards.map((w) => [w.ward_id, w]));

    filteredBeds.forEach((b) => {
      if (!grouped.has(b.ward_id)) {
        const meta = wardMetaById.get(b.ward_id) || {
          ward_id: b.ward_id,
          ward_name: b.ward_name,
          ward_type: b.ward_type,
          floor: b.floor,
          total: 0,
          available: 0,
          occupied: 0,
          cleaning: 0,
          reserved: 0,
        };
        grouped.set(b.ward_id, { ...meta, beds: [] });
      }
      grouped.get(b.ward_id).beds.push(b);
    });

    return Array.from(grouped.values());
  }, [filteredBeds, wards]);

  const availableBeds = useMemo(
    () => beds.filter((b) => b.status === 'AVAILABLE'),
    [beds]
  );

  const turnaroundWatch = useMemo(() => {
    if (canViewHousekeeping && housekeepingTasks.length > 0) {
      return housekeepingTasks.slice(0, 4).map((t) => ({
        id: t.task_id,
        bedId: t.bed_id,
        bedNumber: t.bed_number,
        wardName: t.ward_name,
        kind: 'CLEANING',
        timing: formatElapsedDuration(t.created_at),
        detail: sanitizeClinicalNote(t.notes, bedsById) || 'Awaiting room disinfection clearance',
      }));
    }

    return beds
      .filter((b) => b.status === 'CLEANING' || b.status === 'RESERVED')
      .slice(0, 4)
      .map((b) => ({
        id: b.bed_id,
        bedId: b.bed_id,
        bedNumber: b.bed_number,
        wardName: b.ward_name,
        kind: b.status,
        timing:
          b.status === 'RESERVED' && b.reserved_until
            ? formatTimeRemaining(b.reserved_until)
            : 'In queue',
        detail:
          b.status === 'RESERVED'
            ? 'Active hold awaiting admission confirmation'
            : 'Scheduled for environmental cleaning',
      }));
  }, [canViewHousekeeping, housekeepingTasks, beds, bedsById]);

  const activeBed = useMemo(
    () => beds.find((b) => b.bed_id === activeBedId) || null,
    [beds, activeBedId]
  );

  const openBedInspector = (bed, prefillPatient = null) => {
    setActiveBedId(bed.bed_id);
    setActionError(null);
    setSelectedPatient(prefillPatient);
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
    setSelectedPatient(null);
  };

  const refreshAllBoardData = async () => {
    await Promise.all([
      refetch(),
      refetchWaitlist(),
      canViewHousekeeping ? refetchHousekeeping() : Promise.resolve(),
    ]);
  };

  const handleAdmit = async (e) => {
    e.preventDefault();
    if (!activeBed || !selectedPatient) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await api.beds.admit(activeBed.bed_id, {
        patientId: selectedPatient.patient_id,
        notes: admissionNotes.trim() || undefined,
      });
      pushToast({
        type: 'success',
        title: `Admitted to ${activeBed.bed_number}`,
        message: `${selectedPatient.full_name} (${selectedPatient.uhid}) assigned to ${activeBed.ward_name}.`,
      });
      await refreshAllBoardData();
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
        message: `Housekeeping turnaround scheduled for ${activeBed.bed_number}.`,
      });
      await refreshAllBoardData();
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
        message: `Moved from ${activeBed.bed_number} to ${target?.bed_number || 'receiving bed'}.`,
      });
      await refreshAllBoardData();
      closeInspector();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleAdmitWaitlistPatient = (entry) => {
    if (availableBeds.length === 0 || !canAdmitOrDischarge) return;
    openBedInspector(availableBeds[0], {
      patient_id: entry.patient_id,
      full_name: entry.full_name,
      uhid: entry.uhid,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
            Wards &amp; Bed Board
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Monitor real-time room readiness, active patient stays, and ward transfers across units.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/waitlist"
            className="btn-outline-hairline px-3 py-2 text-xs inline-flex items-center gap-1.5 no-underline"
          >
            <ClockCountdown size={15} />
            Waitlist ({waitlist.length})
          </Link>
          {canViewHousekeeping && (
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

      {/* Horizontal Divided Capacity Strip */}
      <div className="bg-[var(--hairline)] border border-[var(--hairline)] rounded-xl overflow-hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px">
        {[
          { key: 'ALL', label: 'Total Beds', value: metrics.total, tone: 'var(--ink)' },
          { key: 'AVAILABLE', label: 'Ready', value: metrics.available, tone: 'var(--status-available-fg)' },
          { key: 'OCCUPIED', label: 'Occupied', value: metrics.occupied, tone: 'var(--status-critical-fg)' },
          { key: 'RESERVED', label: 'Reserved', value: metrics.reserved, tone: 'var(--status-reserved-fg)' },
          { key: 'CLEANING', label: 'Cleaning', value: metrics.cleaning, tone: 'var(--status-warning-fg)' },
          { key: null, label: 'Occupancy', value: `${metrics.utilization}%`, tone: 'var(--accent-orange)' },
        ].map((item) => {
          const isFilterable = item.key !== null;
          const isSelected = isFilterable && item.key !== 'ALL' && selectedStatus === item.key;
          const Wrapper = isFilterable ? 'button' : 'div';
          return (
            <Wrapper
              key={item.label}
              {...(isFilterable
                ? {
                    type: 'button',
                    onClick: () => setSelectedStatus(item.key),
                  }
                : {})}
              className={`bg-[var(--bg-surface)] px-4 py-3 text-left border-none transition-colors ${
                isFilterable ? 'cursor-pointer hover:bg-[var(--bg-canvas)]' : ''
              } ${isSelected ? 'ring-1 ring-inset ring-[var(--accent-orange)] bg-[var(--accent-orange-tint)]/35' : ''}`}
            >
              <div className="text-[11px] font-medium text-[var(--ink-muted)]">{item.label}</div>
              <div
                className="mt-1 text-xl font-semibold font-mono-data"
                style={{ color: item.tone }}
              >
                {item.value}
              </div>
            </Wrapper>
          );
        })}
      </div>

      {/* Filter Toolbar */}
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
                key={st.key}
                type="button"
                onClick={() => setSelectedStatus(st.key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border-none cursor-pointer transition-colors ${
                  selectedStatus === st.key
                    ? 'bg-[var(--accent-orange-tint)] text-[#C23D00] font-semibold'
                    : 'bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <MagnifyingGlass
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search bed, patient, UHID..."
              aria-label="Search beds or patients"
              className="w-full h-9 sm:h-8 pl-8 pr-3 text-base sm:text-xs bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Main Content Grid + Sticky Operational Rail */}
      {isLoading && !bedsData ? (
        <SkeletonGrid count={8} />
      ) : error && !bedsData ? (
        <ErrorBanner message={`Failed to load beds: ${error.message}`} onRetry={refetch} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Ward-Grouped Bed Sections */}
          <div className="xl:col-span-8 space-y-5">
            {filteredBeds.length === 0 ? (
              <EmptyState
                icon={BedIcon}
                title="No beds match your active filters"
                description={
                  beds.length === 0
                    ? 'No beds are configured for this facility yet.'
                    : 'Adjust the selected ward, status filter, or search text to view rooms.'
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
                      Configure wards &amp; beds
                    </Link>
                  ) : null
                }
              />
            ) : (
              wardSections.map((ward) => {
                const occPct = ward.total > 0 ? Math.round((ward.occupied / ward.total) * 100) : 0;
                const availPct = ward.total > 0 ? (ward.available / ward.total) * 100 : 0;
                const occWidth = ward.total > 0 ? (ward.occupied / ward.total) * 100 : 0;
                const cleanWidth = ward.total > 0 ? (ward.cleaning / ward.total) * 100 : 0;
                const resWidth = ward.total > 0 ? (ward.reserved / ward.total) * 100 : 0;

                return (
                  <section
                    key={ward.ward_id}
                    className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(32,21,21,0.03)]"
                  >
                    {/* Ward Section Header & Stacked Utilization Bar */}
                    <div className="px-4 py-3.5 bg-[var(--bg-canvas-soft)]/70 border-b border-[var(--hairline)] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h3 className="m-0 text-sm font-semibold text-[var(--ink)] truncate">
                            {ward.ward_name}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-surface)] border border-[var(--hairline)] text-[var(--ink-body-warm)]">
                            {formatEnumLabel(ward.ward_type || 'Ward')}
                          </span>
                          {ward.floor && (
                            <span className="text-xs text-[var(--ink-muted)]">{ward.floor}</span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                          <span className="font-mono-data font-semibold text-[var(--status-available-fg)]">
                            {ward.available} ready
                          </span>
                          <span className="text-[var(--hairline-strong)]">·</span>
                          <span className="font-mono-data text-[var(--ink-body-warm)]">
                            {occPct}% occupied ({ward.occupied}/{ward.total})
                          </span>
                        </div>
                      </div>

                      <div
                        className="w-full h-1.5 rounded-full bg-[var(--bg-surface-strong)] overflow-hidden flex"
                        aria-label={`${ward.ward_name} capacity distribution`}
                      >
                        {occWidth > 0 && (
                          <div
                            style={{ width: `${occWidth}%`, backgroundColor: 'var(--status-critical-fg)' }}
                            title={`Occupied: ${ward.occupied}`}
                          />
                        )}
                        {resWidth > 0 && (
                          <div
                            style={{ width: `${resWidth}%`, backgroundColor: 'var(--status-reserved-fg)' }}
                            title={`Reserved: ${ward.reserved}`}
                          />
                        )}
                        {cleanWidth > 0 && (
                          <div
                            style={{ width: `${cleanWidth}%`, backgroundColor: 'var(--status-warning-fg)' }}
                            title={`Cleaning: ${ward.cleaning}`}
                          />
                        )}
                        {availPct > 0 && (
                          <div
                            style={{ width: `${availPct}%`, backgroundColor: 'var(--status-available-fg)' }}
                            title={`Ready: ${ward.available}`}
                          />
                        )}
                      </div>
                    </div>

                    {/* Beds Grid inside Ward */}
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {ward.beds.map((bed) => {
                        const reservedLeft =
                          bed.status === 'RESERVED' && bed.reserved_until
                            ? formatTimeRemaining(bed.reserved_until)
                            : null;
                        const stayDuration =
                          bed.status === 'OCCUPIED' && bed.admitted_at
                            ? formatElapsedDuration(bed.admitted_at)
                            : null;

                        return (
                          <button
                            key={bed.bed_id}
                            type="button"
                            onClick={() => openBedInspector(bed)}
                            className="group text-left bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface)] border border-[var(--hairline)] hover:border-[var(--border-mute)] rounded-xl p-3.5 transition-all shadow-[0_1px_2px_rgba(32,21,21,0.02)] hover:shadow-[0_4px_12px_rgba(32,21,21,0.06)] flex flex-col justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2 w-full">
                              <div className="min-w-0">
                                <div className="font-mono-data text-sm font-semibold text-[var(--ink)]">
                                  {bed.bed_number}
                                </div>
                                {bed.status === 'OCCUPIED' && bed.patient_name ? (
                                  <div className="mt-1 space-y-0.5">
                                    <div className="text-xs font-medium text-[var(--ink-soft)] truncate">
                                      {bed.patient_name}
                                    </div>
                                    {bed.patient_uhid && (
                                      <div className="font-mono-data text-[11px] text-[var(--ink-muted)] truncate">
                                        {bed.patient_uhid}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-xs text-[var(--ink-muted)] mt-1">
                                    {bed.status === 'AVAILABLE'
                                      ? 'Ready for admission'
                                      : bed.status === 'CLEANING'
                                      ? 'Disinfection in progress'
                                      : bed.status === 'RESERVED'
                                      ? 'Hold assigned'
                                      : 'Occupied'}
                                  </div>
                                )}
                              </div>
                              <Badge status={bed.status} />
                            </div>

                            <div className="pt-2 border-t border-[var(--hairline-soft)] flex items-center justify-between text-[11px] text-[var(--ink-muted)] w-full">
                              <span>
                                {stayDuration
                                  ? `Stay ${stayDuration}`
                                  : reservedLeft
                                  ? 'Active hold'
                                  : bed.status === 'CLEANING'
                                  ? 'Housekeeping'
                                  : 'Open bay'}
                              </span>
                              {reservedLeft ? (
                                <span className="font-mono-data font-medium text-[var(--status-reserved-fg)]">
                                  {reservedLeft}
                                </span>
                              ) : (
                                <span className="font-medium text-[var(--ink-body-warm)] group-hover:text-[var(--accent-orange)] transition-colors">
                                  {bed.status === 'OCCUPIED'
                                    ? 'Manage'
                                    : bed.status === 'AVAILABLE' && canAdmitOrDischarge
                                    ? 'Admit →'
                                    : 'Inspect'}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}
          </div>

          {/* Right Operational Rail: Waitlist Queue + Turnaround Watch */}
          <aside className="xl:col-span-4 space-y-4 xl:sticky xl:top-20">
            {/* Priority Admission Queue */}
            <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(32,21,21,0.03)]">
              <div className="px-4 py-3 bg-[var(--bg-canvas-soft)] border-b border-[var(--hairline)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClockCountdown size={15} className="text-[var(--accent-orange)]" />
                  <h3 className="m-0 text-xs font-semibold text-[var(--ink)]">
                    Priority Waitlist Queue
                  </h3>
                </div>
                <Link
                  to="/waitlist"
                  className="text-[11px] font-medium text-[var(--ink-body-warm)] hover:text-[var(--ink)] inline-flex items-center gap-1 no-underline"
                >
                  View all <ArrowRight size={12} />
                </Link>
              </div>

              {waitlist.length === 0 ? (
                <div className="p-4 text-xs text-[var(--ink-muted)]">
                  No patients currently waiting for bed placement.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline-soft)]">
                  {waitlist.slice(0, 5).map((entry) => {
                    const prio = PRIORITY_META[entry.priority] || PRIORITY_META[0];
                    return (
                      <div key={entry.waitlist_id} className="px-4 py-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--ink)] truncate">
                              {entry.full_name}
                            </div>
                            <div className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                              {entry.uhid} · Waiting {formatElapsedDuration(entry.requested_at)}
                            </div>
                          </div>
                          <Badge status={prio.status} label={prio.label} />
                        </div>

                        {entry.notes && (
                          <div className="text-[11px] text-[var(--ink-body-warm)] truncate">
                            {entry.notes}
                          </div>
                        )}

                        {canAdmitOrDischarge && availableBeds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleAdmitWaitlistPatient(entry)}
                            className="btn-outline-hairline w-full h-8 text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UserCheck size={13} />
                            Assign to {availableBeds[0].bed_number}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Turnaround & Holds Watch */}
            <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(32,21,21,0.03)]">
              <div className="px-4 py-3 bg-[var(--bg-canvas-soft)] border-b border-[var(--hairline)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Broom size={15} className="text-[var(--status-warning-fg)]" />
                  <h3 className="m-0 text-xs font-semibold text-[var(--ink)]">
                    Turnaround &amp; Holds Watch
                  </h3>
                </div>
                {canViewHousekeeping && (
                  <Link
                    to="/housekeeping"
                    className="text-[11px] font-medium text-[var(--ink-body-warm)] hover:text-[var(--ink)] inline-flex items-center gap-1 no-underline"
                  >
                    Queue <ArrowRight size={12} />
                  </Link>
                )}
              </div>

              {turnaroundWatch.length === 0 ? (
                <div className="p-4 text-xs text-[var(--ink-muted)]">
                  All cleared rooms are ready; no active bed holds or pending sanitizations.
                </div>
              ) : (
                <div className="divide-y divide-[var(--hairline-soft)]">
                  {turnaroundWatch.map((item) => (
                    <div key={item.id} className="px-4 py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-data text-xs font-semibold text-[var(--ink)]">
                          {item.bedNumber}
                        </span>
                        <Badge
                          status={item.kind}
                          label={item.kind === 'CLEANING' ? `Cleaning · ${item.timing}` : item.timing}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">{item.wardName}</div>
                      <div className="text-[11px] text-[var(--ink-body-warm)] leading-snug">
                        {item.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Slide-Over Bed Action Drawer */}
      <Sheet
        isOpen={Boolean(activeBed)}
        onClose={closeInspector}
        title={activeBed ? `Bed ${activeBed.bed_number}` : 'Bed Details'}
        subtitle={
          activeBed
            ? `${activeBed.ward_name}${activeBed.floor ? ` · ${activeBed.floor}` : ''}`
            : ''
        }
      >
        {activeBed && (
          <div className="space-y-5">
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[var(--bg-canvas-soft)] border border-[var(--hairline)]">
              <div className="text-xs text-[var(--ink-body-warm)]">Current Status</div>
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
                      placeholder="Primary diagnosis, isolation instructions, or attending team"
                      className="w-full p-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg resize-y"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={actionBusy || !selectedPatient}
                    className="btn-primary-orange w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle size={17} weight="bold" />
                    {actionBusy ? 'Admitting patient...' : `Admit to ${activeBed.bed_number}`}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[var(--ink-body-warm)] bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-lg p-3.5">
                  Patient admissions are restricted to Bed Managers, Nurses, or Front Desk staff.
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
                    <div className="text-[11px] text-[var(--ink-muted)]">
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
                      Completes the patient stay and queues {activeBed.bed_number} for housekeeping
                      sanitization before reuse.
                    </p>
                    {canAdmitOrDischarge ? (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleDischarge}
                        className="btn-primary-orange w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <SignOut size={16} weight="bold" />
                        {actionBusy ? 'Processing discharge...' : 'Confirm Discharge'}
                      </button>
                    ) : (
                      <p className="text-xs text-[var(--ink-muted)]">
                        Discharge is restricted to Bed Managers, Nurses, or Front Desk staff.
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
                          Receiving Available Bed
                        </label>
                        <select
                          id="transfer-target-bed"
                          required
                          value={transferTargetId}
                          onChange={(e) => setTransferTargetId(e.target.value)}
                          className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
                        >
                          <option value="">Select receiving bed...</option>
                          {availableBeds
                            .filter((b) => b.bed_id !== activeBed.bed_id)
                            .map((b) => (
                              <option key={b.bed_id} value={b.bed_id}>
                                {b.bed_number} — {b.ward_name} ({formatEnumLabel(b.ward_type || 'Ward')})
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
                          placeholder="Step-down from ICU or unit relocation"
                          className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={actionBusy || !transferTargetId}
                        className="btn-ink-dark w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <ArrowsLeftRight size={16} />
                        {actionBusy ? 'Transferring patient...' : 'Confirm Bed Transfer'}
                      </button>
                    </form>
                  ) : (
                    <p className="text-xs text-[var(--ink-body-warm)]">
                      In-hospital transfers are restricted to Bed Managers or Nursing staff.
                    </p>
                  )
                )}
              </div>
            )}

            {/* Case 3: CLEANING */}
            {activeBed.status === 'CLEANING' && (
              <div className="space-y-4">
                <p className="m-0 text-xs text-[var(--ink-body-warm)] leading-relaxed">
                  Bed {activeBed.bed_number} is awaiting environmental disinfection before returning
                  to service.
                </p>
                {canViewHousekeeping && (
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
