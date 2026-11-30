import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  UsersThree,
  MagnifyingGlass,
  UserPlus,
  GitMerge,
  Copy,
  Check,
  Warning,
  Bed,
  ClockCountdown,
  IdentificationCard,
} from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { useAuth } from '../context/AuthContext';
import { useSyncReporter } from '../components/layout/AppShell';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState, ErrorBanner, SkeletonRows } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { formatDobWithAge, formatEnumLabel, normalizePhoneInput } from '../lib/format';

export function PatientsPage() {
  const { hasRole } = useAuth();
  const { setSyncMeta } = useSyncReporter();
  const { pushToast } = useToast();

  const canRegister = hasRole('FRONT_DESK', 'HOSPITAL_ADMIN');
  const canMerge = hasRole('HOSPITAL_ADMIN');
  const todayIso = new Date().toISOString().slice(0, 10);

  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 20, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [copiedUhid, setCopiedUhid] = useState(null);

  // Selected inline patient dossier & mobile inspect drawer
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [mobileInspectOpen, setMobileInspectOpen] = useState(false);

  // Registration drawer
  const [registerOpen, setRegisterOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [sex, setSex] = useState('FEMALE');
  const [phoneInput, setPhoneInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [regError, setRegError] = useState(null);
  const [duplicateConflict, setDuplicateConflict] = useState(null);

  // Merge drawer
  const [mergeOpen, setMergeOpen] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState(null);

  const fetchPatients = useCallback(
    async (searchText = query, offset = 0) => {
      setLoading(true);
      setLoadError(null);
      try {
        const trimmed = searchText.trim();
        const isUhid = /^UHID-/i.test(trimmed);
        const res = await api.patients.search({
          ...(isUhid ? { uhid: trimmed } : { q: trimmed }),
          limit: 20,
          offset,
        });
        const list = res?.data || [];
        setPatients(list);
        setPagination(res?.pagination || { total: 0, limit: 20, offset });
        setSelectedPatientId((prev) => {
          if (prev && list.some((p) => p.patient_id === prev)) return prev;
          return list[0]?.patient_id || null;
        });
        setSyncMeta({
          isStale: false,
          lastUpdated: new Date(),
          onRefresh: () => fetchPatients(trimmed, offset),
        });
      } catch (err) {
        setLoadError(err.message);
        setSyncMeta({
          isStale: true,
          lastUpdated: null,
          onRefresh: () => fetchPatients(query, offset),
        });
      } finally {
        setLoading(false);
      }
    },
    [query, setSyncMeta]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPatients(query, 0);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, fetchPatients]);

  const activePatient =
    patients.find((p) => p.patient_id === selectedPatientId) || patients[0] || null;

  const handleCopyUhid = async (uhid) => {
    try {
      await navigator.clipboard.writeText(uhid);
      setCopiedUhid(uhid);
      setTimeout(() => setCopiedUhid(null), 1500);
    } catch {
      // Clipboard unsupported
    }
  };

  const resetRegisterForm = () => {
    setFullName('');
    setDateOfBirth('');
    setSex('FEMALE');
    setPhoneInput('');
    setRegError(null);
    setDuplicateConflict(null);
  };

  const submitRegistration = async (allowDuplicatePhone = false) => {
    setSubmitting(true);
    setRegError(null);
    if (!allowDuplicatePhone) setDuplicateConflict(null);

    try {
      const cleanedPhone = normalizePhoneInput(phoneInput);
      const payload = {
        fullName: fullName.trim(),
        dateOfBirth,
        sex,
        ...(cleanedPhone ? { phoneE164: cleanedPhone } : {}),
        allowDuplicatePhone,
      };
      const res = await api.patients.register(payload);
      const created = res?.data;
      pushToast({
        type: 'success',
        title: 'Patient registered',
        message: `${created.full_name} issued ${created.uhid}`,
      });
      setRegisterOpen(false);
      resetRegisterForm();
      await fetchPatients(query, 0);
      if (created?.patient_id) setSelectedPatientId(created.patient_id);
    } catch (err) {
      if (err.code === 'Duplicate_Patient_Detected' && err.details?.existingPatient) {
        setDuplicateConflict(err.details.existingPatient);
      } else {
        setRegError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectPatient = (patient, openDrawerOnNarrow = false) => {
    setSelectedPatientId(patient.patient_id);
    if (openDrawerOnNarrow && window.innerWidth < 1280) {
      setMobileInspectOpen(true);
    }
  };

  const handleMerge = async (e) => {
    e.preventDefault();
    if (!sourceId || !targetId) return;
    setMerging(true);
    setMergeError(null);
    try {
      await api.patients.merge(sourceId, targetId);
      pushToast({
        type: 'success',
        title: 'Records merged',
        message: 'Duplicate patient profile archived into the primary medical record.',
      });
      setMergeOpen(false);
      setSourceId('');
      setTargetId('');
      await fetchPatients(query, 0);
    } catch (err) {
      setMergeError(err.message);
    } finally {
      setMerging(false);
    }
  };

  const renderDossierBody = (patient) => (
    <div className="space-y-4">
      <div className="pb-3 border-b border-[var(--hairline-soft)] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-base font-semibold text-[var(--ink)] truncate">
            {patient.full_name}
          </div>
          <div className="mt-1 inline-flex items-center gap-1.5 font-mono-data text-xs text-[var(--ink-body-warm)]">
            <span>{patient.uhid}</span>
            <button
              type="button"
              onClick={() => handleCopyUhid(patient.uhid)}
              aria-label={`Copy UHID ${patient.uhid}`}
              className="p-1 rounded hover:bg-[var(--bg-surface-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] bg-transparent border-none cursor-pointer"
            >
              {copiedUhid === patient.uhid ? (
                <Check size={13} className="text-[var(--status-available-fg)]" />
              ) : (
                <Copy size={13} />
              )}
            </button>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] text-[var(--ink-soft)] shrink-0">
          {formatEnumLabel(patient.sex) || 'Unspecified'}
        </span>
      </div>

      <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl divide-y divide-[var(--hairline-soft)]">
        {[
          ['Hospital UHID', patient.uhid],
          ['Age & Date of Birth', formatDobWithAge(patient.date_of_birth)],
          ['Sex', formatEnumLabel(patient.sex) || 'Not specified'],
          ['Phone Number', patient.phone_e164 || 'Not recorded'],
          ['Registered On', new Date(patient.created_at).toLocaleDateString()],
        ].map(([k, v]) => (
          <div key={k} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
            <span className="text-[var(--ink-muted)]">{k}</span>
            <span className="font-mono-data font-medium text-[var(--ink)] text-right break-all">
              {v}
            </span>
          </div>
        ))}
      </div>

      <div className="space-y-2 pt-1">
        {hasRole('BED_MANAGER', 'NURSE', 'FRONT_DESK', 'HOSPITAL_ADMIN') && (
          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/beds"
              className="btn-outline-hairline px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5 no-underline"
            >
              <Bed size={14} />
              Bed Board
            </Link>
            <Link
              to="/waitlist"
              className="btn-outline-hairline px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5 no-underline"
            >
              <ClockCountdown size={14} />
              Waitlist
            </Link>
          </div>
        )}
        {canMerge && patients.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setMergeError(null);
              setSourceId(patient.patient_id);
              setTargetId('');
              setMobileInspectOpen(false);
              setMergeOpen(true);
            }}
            className="btn-outline-hairline w-full px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <GitMerge size={14} />
            Merge Duplicate Profile
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
            Patient Registry
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Search hospital medical records, register new patients, and resolve duplicate profiles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canMerge && (
            <button
              type="button"
              onClick={() => {
                setMergeError(null);
                setMergeOpen(true);
              }}
              className="btn-outline-hairline px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <GitMerge size={15} />
              Merge Duplicates
            </button>
          )}
          {canRegister && (
            <button
              type="button"
              onClick={() => {
                resetRegisterForm();
                setRegisterOpen(true);
              }}
              className="btn-primary-orange px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus size={15} weight="bold" />
              Register Patient
            </button>
          )}
        </div>
      </div>

      {/* Search Strip */}
      <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-lg">
          <MagnifyingGlass
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by patient name, UHID, or phone number..."
            aria-label="Search patient registry"
            className="w-full h-10 sm:h-9 pl-9 pr-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
          />
        </div>
        <div className="text-xs font-mono-data text-[var(--ink-muted)]">
          Showing {patients.length} of {pagination.total} records
        </div>
      </div>

      {/* Directory + Inline Patient Dossier */}
      {loading && patients.length === 0 ? (
        <SkeletonRows rows={6} />
      ) : loadError ? (
        <ErrorBanner message={loadError} onRetry={() => fetchPatients(query, 0)} />
      ) : patients.length === 0 ? (
        <EmptyState
          icon={UsersThree}
          title="No patients found"
          description={
            query
              ? `No hospital records matched "${query}".`
              : 'This hospital registry has no patient profiles yet.'
          }
          action={
            canRegister && (
              <button
                type="button"
                onClick={() => {
                  resetRegisterForm();
                  setRegisterOpen(true);
                }}
                className="btn-primary-orange px-4 py-2 text-xs cursor-pointer"
              >
                Register First Patient
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Patient Directory Table */}
          <div className="xl:col-span-8 bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="responsive-table w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-[var(--bg-surface-strong)] border-b border-[var(--hairline)] text-[11px] font-mono-data uppercase tracking-wider text-[var(--ink-muted)]">
                    <th className="py-2.5 px-4 font-semibold">UHID</th>
                    <th className="py-2.5 px-4 font-semibold">Patient Name</th>
                    <th className="py-2.5 px-4 font-semibold">Age / DOB</th>
                    <th className="py-2.5 px-4 font-semibold">Sex</th>
                    <th className="py-2.5 px-4 font-semibold">Phone Number</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {patients.map((p) => {
                    const isSelected = activePatient?.patient_id === p.patient_id;
                    return (
                      <tr
                        key={p.patient_id}
                        onClick={() => handleSelectPatient(p, false)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent-orange-tint)]/30'
                            : 'hover:bg-[var(--bg-canvas-soft)]/60'
                        }`}
                      >
                        <td
                          data-label="UHID"
                          className="py-3 px-4 font-mono-data text-xs font-medium text-[var(--ink)] whitespace-nowrap"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {p.uhid}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyUhid(p.uhid);
                              }}
                              aria-label={`Copy UHID ${p.uhid}`}
                              className="p-1 rounded hover:bg-[var(--bg-surface-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)] bg-transparent border-none cursor-pointer"
                            >
                              {copiedUhid === p.uhid ? (
                                <Check size={13} className="text-[var(--status-available-fg)]" />
                              ) : (
                                <Copy size={13} />
                              )}
                            </button>
                          </span>
                        </td>
                        <td data-label="Patient Name" className="py-3 px-4 font-medium text-[var(--ink)]">
                          {p.full_name}
                        </td>
                        <td
                          data-label="Age / DOB"
                          className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)] whitespace-nowrap"
                        >
                          {formatDobWithAge(p.date_of_birth)}
                        </td>
                        <td data-label="Sex" className="py-3 px-4 text-xs text-[var(--ink-body-warm)]">
                          {formatEnumLabel(p.sex)}
                        </td>
                        <td
                          data-label="Phone Number"
                          className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)] whitespace-nowrap"
                        >
                          {p.phone_e164 || '—'}
                        </td>
                        <td className="cell-actions py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectPatient(p, true);
                            }}
                            className={`px-3 py-1.5 md:py-1 text-xs cursor-pointer ${
                              isSelected ? 'btn-ink-dark' : 'btn-outline-hairline'
                            }`}
                          >
                            {isSelected ? 'Selected' : 'View'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination.total > pagination.limit && (
              <div className="px-4 py-3 bg-[var(--bg-canvas-soft)] border-t border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={pagination.offset === 0}
                  onClick={() => fetchPatients(query, Math.max(0, pagination.offset - pagination.limit))}
                  className="btn-outline-hairline px-3 py-1 text-xs cursor-pointer disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-mono-data text-xs text-[var(--ink-muted)]">
                  Showing {pagination.offset + 1}–
                  {Math.min(pagination.offset + patients.length, pagination.total)} of{' '}
                  {pagination.total}
                </span>
                <button
                  type="button"
                  disabled={pagination.offset + pagination.limit >= pagination.total}
                  onClick={() => fetchPatients(query, pagination.offset + pagination.limit)}
                  className="btn-outline-hairline px-3 py-1 text-xs cursor-pointer disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {/* Sticky Desktop Patient Dossier */}
          {activePatient && (
            <aside className="hidden xl:block xl:col-span-4 xl:sticky xl:top-20 bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(32,21,21,0.03)]">
              <div className="px-4 py-3 bg-[var(--bg-canvas-soft)] border-b border-[var(--hairline)] flex items-center gap-2">
                <IdentificationCard size={16} className="text-[var(--accent-orange)]" />
                <h3 className="m-0 text-xs font-semibold text-[var(--ink)]">
                  Patient Dossier
                </h3>
              </div>
              <div className="p-4">{renderDossierBody(activePatient)}</div>
            </aside>
          )}
        </div>
      )}

      {/* Register Patient Sheet */}
      <Sheet
        isOpen={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register New Patient"
        subtitle="Creates a permanent medical record and assigns a hospital UHID"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitRegistration(false);
          }}
          className="space-y-4"
        >
          {regError && (
            <div
              role="alert"
              className="rounded-xl p-3 text-xs border"
              style={{
                backgroundColor: 'var(--status-critical-bg)',
                borderColor: 'var(--status-critical-border)',
                color: 'var(--ink)',
              }}
            >
              {regError}
            </div>
          )}

          {duplicateConflict && (
            <div
              role="alert"
              className="rounded-xl p-4 border space-y-3"
              style={{
                backgroundColor: 'var(--status-warning-bg)',
                borderColor: 'var(--status-warning-border)',
              }}
            >
              <div className="flex items-start gap-2 text-xs font-semibold text-[var(--status-warning-fg)]">
                <Warning size={17} weight="fill" className="shrink-0 mt-0.5" />
                <span>Potential duplicate patient detected</span>
              </div>
              <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-[var(--ink)]">{duplicateConflict.full_name}</div>
                <div className="font-mono-data text-[var(--ink-body-warm)]">
                  {duplicateConflict.uhid} · DOB {duplicateConflict.date_of_birth?.slice(0, 10)} ·{' '}
                  {duplicateConflict.phone_e164}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRegisterOpen(false);
                    setQuery(duplicateConflict.uhid);
                  }}
                  className="btn-ink-dark px-3 py-1.5 text-xs cursor-pointer"
                >
                  Open Existing Record
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitRegistration(true)}
                  className="btn-primary-orange px-3 py-1.5 text-xs cursor-pointer"
                >
                  Register Anyway (Allow Shared Phone)
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="reg-name" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Full Legal Name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="reg-dob" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Date of Birth
              </label>
              <input
                id="reg-dob"
                type="date"
                required
                max={todayIso}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-sex" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Sex
              </label>
              <select
                id="reg-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-phone" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Phone Number (Optional)
            </label>
            <input
              id="reg-phone"
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 93484 78990"
              className="w-full h-10 px-3 text-base sm:text-sm font-mono-data bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
            <p className="m-0 text-[11px] text-[var(--ink-muted)]">
              Include country code (spaces or dashes accepted). Checked against date of birth to
              avoid duplicates.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary-orange w-full h-11 px-4 text-sm cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Registering patient...' : 'Register Patient'}
          </button>
        </form>
      </Sheet>

      {/* Narrow Screen Patient Dossier Sheet */}
      <Sheet
        isOpen={mobileInspectOpen && Boolean(activePatient)}
        onClose={() => setMobileInspectOpen(false)}
        title={activePatient?.full_name || 'Patient Dossier'}
        subtitle={activePatient?.uhid}
      >
        {activePatient && renderDossierBody(activePatient)}
      </Sheet>

      {/* Admin Merge Records Sheet */}
      <Sheet
        isOpen={mergeOpen}
        onClose={() => setMergeOpen(false)}
        title="Merge Duplicate Patient Records"
        subtitle="Archives duplicate profile into the retained primary medical record"
      >
        <form onSubmit={handleMerge} className="space-y-4">
          {mergeError && (
            <div
              role="alert"
              className="rounded-xl p-3 text-xs border"
              style={{
                backgroundColor: 'var(--status-critical-bg)',
                borderColor: 'var(--status-critical-border)',
                color: 'var(--ink)',
              }}
            >
              {mergeError}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="merge-source" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Duplicate Record (Will be archived)
            </label>
            <select
              id="merge-source"
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
            >
              <option value="">Select duplicate patient...</option>
              {patients.map((p) => (
                <option key={p.patient_id} value={p.patient_id}>
                  {p.full_name} ({p.uhid})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="merge-target" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Primary Record (Retained)
            </label>
            <select
              id="merge-target"
              required
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
            >
              <option value="">Select primary patient...</option>
              {patients
                .filter((p) => p.patient_id !== sourceId)
                .map((p) => (
                  <option key={p.patient_id} value={p.patient_id}>
                    {p.full_name} ({p.uhid})
                  </option>
                ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={merging || !sourceId || !targetId}
            className="btn-primary-orange w-full h-11 px-4 text-sm cursor-pointer disabled:opacity-50"
          >
            {merging ? 'Merging records...' : 'Confirm Record Merge'}
          </button>
        </form>
      </Sheet>
    </div>
  );
}
