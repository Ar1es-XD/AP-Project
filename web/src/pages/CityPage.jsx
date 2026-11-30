import React, { useState, useMemo } from 'react';
import {
  PaperPlaneTilt,
  WarningCircle,
  CheckCircle,
  XCircle,
  ShieldCheck,
} from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState, ErrorBanner, SkeletonRows } from '../components/ui/EmptyState';
import { PatientPicker } from '../components/shared/PatientPicker';
import { useToast } from '../components/ui/Toast';
import { calculateCityStrain, rankReferralCandidates, formatTimeRemaining } from '../lib/analytics';
import { formatEnumLabel } from '../lib/format';

export function CityPage() {
  const { user, hasRole } = useAuth();
  const { pushToast } = useToast();

  const canManageReferrals = hasRole('BED_MANAGER', 'DOCTOR', 'HOSPITAL_ADMIN');
  const canUpdateReferralStatus = hasRole('BED_MANAGER', 'HOSPITAL_ADMIN');

  const {
    data: capacityRes,
    isLoading: capLoading,
    error: capError,
    refetch: refetchCap,
  } = usePolling(() => api.city.capacity(), 8000);

  const [direction, setDirection] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');

  const {
    data: refRes,
    isLoading: refLoading,
    refetch: refetchRefs,
  } = usePolling(
    () =>
      api.city.listReferrals({
        direction,
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 50,
      }),
    8000,
    canManageReferrals
  );

  const summary = capacityRes?.data?.summary || {};
  const facilities = useMemo(() => capacityRes?.data?.facilities || [], [capacityRes]);
  const referrals = useMemo(() => refRes?.data || [], [refRes]);

  const strain = useMemo(() => {
    const icuOcc = Number(summary.icu_occupied_beds || 0);
    const icuTot = Number(summary.icu_total_beds || 0);
    const totalBeds = Number(summary.total_beds || 0);
    const occBeds = Number(summary.occupied_beds || 0);
    const wardTot = Math.max(0, totalBeds - icuTot);
    const wardOcc = Math.max(0, occBeds - icuOcc);
    const docs = Number(summary.live_doctors_count || 0);
    const queue = Number(summary.active_queue_count || 0);
    const opdRho = docs > 0 ? Math.min(1, queue / (docs * 12)) : queue > 0 ? 1 : 0;

    return calculateCityStrain({
      icu_occupied: icuOcc,
      icu_total: icuTot,
      opd_rho: opdRho,
      ward_occupied: wardOcc,
      ward_total: wardTot,
    });
  }, [summary]);

  const rankedCandidates = useMemo(
    () =>
      rankReferralCandidates({
        originHospitalId: user?.hospitalId,
        facilities,
      }),
    [user?.hospitalId, facilities]
  );

  // Dispatch referral drawer
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [destinationId, setDestinationId] = useState('');
  const [priority, setPriority] = useState('URGENT');
  const [expiresHours, setExpiresHours] = useState(12);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [dispatchError, setDispatchError] = useState(null);

  const openDispatchSheet = (prefillDestId = '') => {
    setSelectedPatient(null);
    setDestinationId(
      prefillDestId || rankedCandidates[0]?.hospital_id || facilities.find((f) => f.hospital_id !== user?.hospitalId)?.hospital_id || ''
    );
    setPriority('URGENT');
    setExpiresHours(12);
    setReason('');
    setNotes('');
    setIdempotencyKey(crypto.randomUUID());
    setDispatchError(null);
    setDispatchOpen(true);
  };

  const handleDispatch = async (e) => {
    e.preventDefault();
    if (!selectedPatient || !destinationId || reason.trim().length < 3) return;
    setDispatchBusy(true);
    setDispatchError(null);
    try {
      const res = await api.city.dispatchReferral(
        {
          destinationHospitalId: destinationId,
          patientId: selectedPatient.patient_id,
          reason: reason.trim(),
          priority,
          expiresHours: Number(expiresHours),
          notes: notes.trim() || undefined,
        },
        idempotencyKey
      );
      const destFac = facilities.find((f) => f.hospital_id === destinationId);
      pushToast({
        type: 'success',
        title: res._idempotentReplay ? 'Transfer request already recorded' : 'Referral sent',
        message: `${selectedPatient.full_name} referred to ${destFac?.hospital_name || 'receiving facility'}.`,
      });
      setDispatchOpen(false);
      await refetchRefs();
    } catch (err) {
      setDispatchError(err.message);
    } finally {
      setDispatchBusy(false);
    }
  };

  const handleStatusUpdate = async (referralId, nextStatus) => {
    try {
      await api.city.updateReferralStatus(referralId, { status: nextStatus });
      pushToast({
        type: 'success',
        title: `Referral ${nextStatus.toLowerCase()}`,
        message: `Referral marked ${formatEnumLabel(nextStatus).toLowerCase()}.`,
      });
      await refetchRefs();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Status transition rejected',
        message: err.message,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
            Regional Capacity Grid &amp; Referral Hub
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Regional hospital bed availability, strain overview, and inter-facility patient transfers.
          </p>
        </div>

        {canManageReferrals && (
          <button
            type="button"
            disabled={facilities.filter((f) => f.hospital_id !== user?.hospitalId).length === 0}
            onClick={() => openDispatchSheet()}
            className="btn-primary-orange px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <PaperPlaneTilt size={15} weight="bold" />
            Dispatch Referral
          </button>
        )}
      </div>

      {/* Regional HSI Telemetry Band with Subtle ElevenLabs Atmospheric Depth */}
      <div className="relative overflow-hidden bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-5 sm:p-6">
        <div
          className="ambient-orb w-72 h-72 -top-24 -right-12 opacity-45"
          style={{ background: 'radial-gradient(circle, var(--orb-sky), transparent 70%)' }}
          aria-hidden="true"
        />
        <div
          className="ambient-orb w-64 h-64 -bottom-24 left-1/3 opacity-35"
          style={{ background: 'radial-gradient(circle, var(--orb-peach), transparent 70%)' }}
          aria-hidden="true"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-[var(--ink-soft)]">
                Healthcare Strain Index (HSI)
              </span>
              <Badge status={strain.severity_category} />
            </div>
            <div className="flex items-baseline gap-3">
              <span className="font-mono-data text-4xl font-semibold text-[var(--ink)] tracking-tight">
                {strain.strain_index_hsi.toFixed(2)}
              </span>
              <span className="text-xs text-[var(--ink-muted)] font-mono-data">/ 1.00 scale</span>
            </div>
            <p className="m-0 text-xs text-[var(--ink-body-warm)] leading-relaxed">
              Composite regional index combining ICU demand, general ward occupancy, and outpatient load.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="bg-[var(--hairline)] border border-[var(--hairline)] rounded-xl overflow-hidden grid grid-cols-2 sm:grid-cols-4 gap-px">
              {[
                { label: 'Facilities', value: summary.total_hospitals ?? 0 },
                { label: 'Available / Total', value: `${summary.available_beds ?? 0}/${summary.total_beds ?? 0}` },
                {
                  label: 'ICU Occupancy',
                  value: `${Math.round(Number(summary.regional_icu_occupancy_rate || 0) * 100)}%`,
                },
                { label: 'Active Queue', value: summary.active_queue_count ?? 0 },
              ].map((stat) => (
                <div key={stat.label} className="bg-[var(--bg-surface)] px-4 py-3.5">
                  <div className="text-[11px] font-medium text-[var(--ink-muted)]">{stat.label}</div>
                  <div className="mt-1 font-mono-data text-lg font-semibold text-[var(--ink)]">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-[var(--bg-surface)]/90 border border-[var(--hairline)] rounded-xl px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'ICU Demand', pct: Math.round(strain.components.icu_ratio * 100) },
                { label: 'General Ward Load', pct: Math.round(strain.components.ward_ratio * 100) },
                { label: 'Outpatient Queue', pct: Math.round(strain.components.opd_ratio * 100) },
              ].map((factor) => (
                <div key={factor.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--ink-muted)]">{factor.label}</span>
                    <span className="font-mono-data font-semibold text-[var(--ink)]">
                      {factor.pct}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-surface-strong)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${factor.pct}%`,
                        backgroundColor:
                          factor.pct >= 85
                            ? 'var(--status-critical-fg)'
                            : factor.pct >= 65
                            ? 'var(--status-warning-fg)'
                            : 'var(--status-available-fg)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Regional Facility Capacity Table */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="m-0 text-base font-semibold text-[var(--ink)]">
            Facility Capacity Overview
          </h3>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
            <ShieldCheck size={14} className="text-[var(--status-available-fg)] shrink-0" />
            Regional census · De-identified counts
          </span>
        </div>

        {capLoading && !capacityRes ? (
          <SkeletonRows rows={3} />
        ) : capError && !capacityRes ? (
          <ErrorBanner message={capError.message} onRetry={refetchCap} />
        ) : (
          <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="responsive-table w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-[var(--bg-surface-strong)] border-b border-[var(--hairline)] text-[11px] font-mono-data uppercase tracking-wider text-[var(--ink-muted)]">
                    <th className="py-2.5 px-4 font-semibold">Facility</th>
                    <th className="py-2.5 px-4 font-semibold">Type</th>
                    <th className="py-2.5 px-4 font-semibold">Available / Total</th>
                    <th className="py-2.5 px-4 font-semibold">ICU Free</th>
                    <th className="py-2.5 px-4 font-semibold">Cleaning</th>
                    <th className="py-2.5 px-4 font-semibold">Occupancy</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {facilities.map((fac) => {
                    const isSelf = fac.hospital_id === user?.hospitalId;
                    const occPct = Math.round(Number(fac.bed_occupancy_rate || 0) * 100);
                    return (
                      <tr
                        key={fac.hospital_id}
                        className="hover:bg-[var(--bg-canvas-soft)]/60 transition-colors"
                      >
                        <td data-label="Facility" className="py-3 px-4">
                          <div className="min-w-0 text-right md:text-left">
                            <div className="font-medium text-[var(--ink)] flex flex-wrap items-center justify-end md:justify-start gap-2">
                              <span>{fac.hospital_name}</span>
                              {isSelf && (
                                <span className="font-mono-data text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] text-[var(--ink-soft)]">
                                  Current
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)]">{fac.city_name}</div>
                          </div>
                        </td>
                        <td
                          data-label="Type"
                          className="py-3 px-4 text-xs text-[var(--ink-body-warm)]"
                        >
                          {formatEnumLabel(fac.hospital_type || 'GENERAL')}
                        </td>
                        <td
                          data-label="Available / Total"
                          className="py-3 px-4 font-mono-data text-xs font-semibold text-[var(--ink)]"
                        >
                          {fac.available_beds} / {fac.total_beds}
                        </td>
                        <td
                          data-label="ICU Free"
                          className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)]"
                        >
                          {fac.icu_available_beds} / {fac.icu_total_beds}
                        </td>
                        <td
                          data-label="Cleaning"
                          className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)]"
                        >
                          {fac.cleaning_beds}
                        </td>
                        <td data-label="Occupancy" className="py-3 px-4">
                          <div className="flex items-center justify-end md:justify-start gap-2">
                            <div className="w-20 h-1.5 rounded-full bg-[var(--bg-surface-strong)] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${occPct}%`,
                                  backgroundColor:
                                    occPct >= 85
                                      ? 'var(--status-critical-fg)'
                                      : occPct >= 65
                                      ? 'var(--status-warning-fg)'
                                      : 'var(--status-available-fg)',
                                }}
                              />
                            </div>
                            <span className="font-mono-data text-xs text-[var(--ink-body-warm)]">
                              {occPct}%
                            </span>
                          </div>
                        </td>
                        <td className="cell-actions py-3 px-4 text-right">
                          {!isSelf && canManageReferrals ? (
                            <button
                              type="button"
                              onClick={() => openDispatchSheet(fac.hospital_id)}
                              className="btn-outline-hairline px-3 py-1.5 md:py-1 text-xs cursor-pointer whitespace-nowrap"
                            >
                              Refer Here
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--ink-muted)]">—</span>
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
      </section>

      {/* Inter-Hospital Referrals Section (Role-gated to match backend RBAC) */}
      {canManageReferrals ? (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="m-0 text-base font-semibold text-[var(--ink)]">
              Inter-Hospital Referrals
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-lg p-0.5">
                {[
                  ['all', 'All'],
                  ['outgoing', 'Outgoing'],
                  ['incoming', 'Incoming'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDirection(val)}
                    className={`px-3 py-1 rounded-md text-xs font-medium border-none cursor-pointer ${
                      direction === val
                        ? 'bg-[var(--bg-surface)] text-[var(--ink)] font-semibold'
                        : 'bg-transparent text-[var(--ink-muted)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter referral status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 sm:h-8 px-2.5 text-base sm:text-xs bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value="">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="REJECTED">Rejected</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
          </div>

          {refLoading && !refRes ? (
            <SkeletonRows rows={4} />
          ) : referrals.length === 0 ? (
            <EmptyState
              icon={PaperPlaneTilt}
              title="No matching referrals"
              description="Inter-hospital transfers originating from or routed to your facility appear here."
            />
          ) : (
            <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="responsive-table w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-[var(--bg-surface-strong)] border-b border-[var(--hairline)] text-[11px] font-mono-data uppercase tracking-wider text-[var(--ink-muted)]">
                      <th className="py-2.5 px-3 xl:px-4 font-semibold">Priority &amp; Status</th>
                      <th className="py-2.5 px-3 xl:px-4 font-semibold">Patient</th>
                      <th className="py-2.5 px-3 xl:px-4 font-semibold">Route</th>
                      <th className="py-2.5 px-3 xl:px-4 font-semibold">Reason</th>
                      <th className="py-2.5 px-3 xl:px-4 font-semibold">Expiry</th>
                      <th className="py-2.5 px-3 xl:px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {referrals.map((r) => {
                      const isOrigin = r.origin_hospital_id === user?.hospitalId;
                      const isDest = r.destination_hospital_id === user?.hospitalId;
                      return (
                        <tr
                          key={r.referral_id}
                          className="hover:bg-[var(--bg-canvas-soft)]/60 transition-colors"
                        >
                          <td data-label="Priority & Status" className="py-3 px-3 xl:px-4 whitespace-nowrap">
                            <div className="flex flex-wrap justify-end md:justify-start gap-1.5">
                              <Badge status={r.priority} />
                              <Badge status={r.status} />
                            </div>
                          </td>
                          <td data-label="Patient" className="py-3 px-3 xl:px-4">
                            <div className="min-w-0 text-right md:text-left">
                              <div className="font-medium text-[var(--ink)]">{r.patient_name}</div>
                              <div className="font-mono-data text-[11px] text-[var(--ink-muted)] whitespace-nowrap">
                                {r.patient_uhid}
                              </div>
                            </div>
                          </td>
                          <td data-label="Route" className="py-3 px-3 xl:px-4 text-xs text-[var(--ink-body-warm)]">
                            <span className="min-w-0">
                              <span className={isOrigin ? 'font-semibold text-[var(--ink)]' : ''}>
                                {r.origin_hospital_name}
                              </span>{' '}
                              →{' '}
                              <span className={isDest ? 'font-semibold text-[var(--ink)]' : ''}>
                                {r.destination_hospital_name}
                              </span>
                            </span>
                          </td>
                          <td data-label="Reason" className="py-3 px-3 xl:px-4 text-xs text-[var(--ink-body-warm)] md:max-w-[125px] xl:max-w-xs truncate">
                            {r.reason}
                          </td>
                          <td data-label="Expiry" className="py-3 px-3 xl:px-4 font-mono-data text-xs text-[var(--ink-muted)] whitespace-nowrap">
                            {r.status === 'PENDING' ? formatTimeRemaining(r.expires_at) : '—'}
                          </td>
                          <td className="cell-actions py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {canUpdateReferralStatus && r.status === 'PENDING' && isDest && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusUpdate(r.referral_id, 'ACCEPTED')}
                                    className="btn-ink-dark px-2.5 py-1.5 md:py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <CheckCircle size={13} />
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusUpdate(r.referral_id, 'REJECTED')}
                                    className="btn-outline-hairline px-2.5 py-1.5 md:py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <XCircle size={13} />
                                    Reject
                                  </button>
                                </>
                              )}
                              {canUpdateReferralStatus && r.status === 'PENDING' && isOrigin && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusUpdate(r.referral_id, 'CANCELLED')}
                                  className="btn-outline-hairline px-2.5 py-1.5 md:py-1 text-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              )}
                              {canUpdateReferralStatus && r.status === 'ACCEPTED' && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusUpdate(r.referral_id, 'COMPLETED')}
                                  className="btn-primary-orange px-2.5 py-1.5 md:py-1 text-xs cursor-pointer"
                                >
                                  Mark Completed
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-4 text-xs text-[var(--ink-body-warm)]">
          Viewing aggregated regional capacity. Patient-level transfer records are visible only to
          hospital clinical staff.
        </div>
      )}

      {/* Dispatch Referral Drawer */}
      <Sheet
        isOpen={dispatchOpen}
        onClose={() => setDispatchOpen(false)}
        title="Dispatch Inter-Hospital Referral"
        subtitle="Select an inpatient and receiving hospital to request a transfer"
      >
        <form onSubmit={handleDispatch} className="space-y-4">
          {dispatchError && (
            <div
              role="alert"
              className="rounded-xl p-3 text-xs border flex items-start gap-2"
              style={{
                backgroundColor: 'var(--status-critical-bg)',
                borderColor: 'var(--status-critical-border)',
                color: 'var(--ink)',
              }}
            >
              <WarningCircle size={16} weight="fill" className="text-[var(--status-critical-fg)] shrink-0" />
              <span>{dispatchError}</span>
            </div>
          )}

          <PatientPicker
            label="Origin Patient"
            selectedPatient={selectedPatient}
            onSelect={setSelectedPatient}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="ref-dest"
              className="block text-xs font-semibold text-[var(--ink-soft)]"
            >
              Destination Facility
            </label>
            <select
              id="ref-dest"
              required
              value={destinationId}
              onChange={(e) => setDestinationId(e.target.value)}
              className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
            >
              <option value="">Select receiving facility...</option>
              {facilities
                .filter((f) => f.hospital_id !== user?.hospitalId)
                .map((f) => {
                  const ranked = rankedCandidates.find((r) => r.hospital_id === f.hospital_id);
                  return (
                    <option key={f.hospital_id} value={f.hospital_id}>
                      {f.hospital_name} — {f.available_beds} beds free
                      {ranked ? ` (Score ${ranked.score})` : ''}
                    </option>
                  );
                })}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="ref-priority"
                className="block text-xs font-semibold text-[var(--ink-soft)]"
              >
                Transfer Priority
              </label>
              <select
                id="ref-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value="ROUTINE">Routine</option>
                <option value="URGENT">Urgent</option>
                <option value="EMERGENCY">Emergency</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ref-expiry"
                className="block text-xs font-semibold text-[var(--ink-soft)]"
              >
                Expiry Window (Hours)
              </label>
              <input
                id="ref-expiry"
                type="number"
                min={1}
                max={72}
                required
                value={expiresHours}
                onChange={(e) => setExpiresHours(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm font-mono-data bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ref-reason"
              className="block text-xs font-semibold text-[var(--ink-soft)]"
            >
              Clinical Transfer Justification
            </label>
            <input
              id="ref-reason"
              type="text"
              required
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Tertiary cardiothoracic ICU step-up required"
              className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ref-notes" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Handover Notes (Optional)
            </label>
            <textarea
              id="ref-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Transport equipment or airway precautions"
              className="w-full p-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={dispatchBusy || !selectedPatient || !destinationId}
            className="btn-primary-orange w-full h-11 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <PaperPlaneTilt size={16} weight="bold" />
            {dispatchBusy ? 'Sending referral...' : 'Send Referral'}
          </button>
        </form>
      </Sheet>
    </div>
  );
}
