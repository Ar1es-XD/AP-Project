import React, { useState, useEffect, useCallback } from 'react';
import {
  MagnifyingGlass,
  UserPlus,
  GitMerge,
  Copy,
  Check,
  Warning,
  UsersThree,
} from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { useAuth } from '../context/AuthContext';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState, ErrorBanner, SkeletonRows } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { useSyncReporter } from '../components/layout/AppShell';

export function PatientsPage() {
  const { hasRole } = useAuth();
  const { pushToast } = useToast();
  const { setSyncMeta } = useSyncReporter();

  const canRegister = hasRole('FRONT_DESK', 'HOSPITAL_ADMIN');
  const canMerge = hasRole('HOSPITAL_ADMIN');

  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 20, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [copiedUhid, setCopiedUhid] = useState(null);

  // Registration drawer
  const [registerOpen, setRegisterOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [sex, setSex] = useState('FEMALE');
  const [phoneE164, setPhoneE164] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [regError, setRegError] = useState(null);
  const [duplicateConflict, setDuplicateConflict] = useState(null);

  // Inspect drawer
  const [inspectedPatient, setInspectedPatient] = useState(null);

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
        setPatients(res?.data || []);
        setPagination(res?.pagination || { total: 0, limit: 20, offset });
        setSyncMeta({ isStale: false, lastUpdated: new Date(), onRefresh: () => fetchPatients(trimmed, offset) });
      } catch (err) {
        setLoadError(err.message);
        setSyncMeta({ isStale: true, lastUpdated: null, onRefresh: () => fetchPatients(query, offset) });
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

  const handleCopyUhid = async (uhid) => {
    try {
      await navigator.clipboard.writeText(uhid);
      setCopiedUhid(uhid);
      setTimeout(() => setCopiedUhid(null), 1500);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const resetRegisterForm = () => {
    setFullName('');
    setDateOfBirth('');
    setSex('FEMALE');
    setPhoneE164('');
    setRegError(null);
    setDuplicateConflict(null);
  };

  const submitRegistration = async (allowDuplicatePhone = false) => {
    setSubmitting(true);
    setRegError(null);
    if (!allowDuplicatePhone) setDuplicateConflict(null);

    try {
      const payload = {
        fullName: fullName.trim(),
        dateOfBirth,
        sex,
        ...(phoneE164.trim() ? { phoneE164: phoneE164.trim() } : {}),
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

  const handleInspect = async (patientId) => {
    try {
      const res = await api.patients.getById(patientId);
      setInspectedPatient(res?.data || null);
    } catch (err) {
      pushToast({ type: 'error', title: 'Unable to load record', message: err.message });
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
        message: 'Duplicate UHID archived with pointer cycle check verified.',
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
            Patient Registry
          </h2>
          <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
            Search hospital-scoped patient identities, issue atomic UHID identifiers, and resolve duplicates.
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
            placeholder="Search name, UHID-YYYYMMDD-XXXX, or phone..."
            aria-label="Search patient registry"
            className="w-full h-10 sm:h-9 pl-9 pr-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
          />
        </div>
        <div className="text-xs font-mono-data text-[var(--ink-muted)]">
          Showing {patients.length} of {pagination.total} records
        </div>
      </div>

      {/* Patient Directory Table */}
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
              : 'This hospital registry currently has no patient profiles.'
          }
          action={
            canRegister && (
              <button
                type="button"
                onClick={() => setRegisterOpen(true)}
                className="btn-primary-orange px-4 py-2 text-xs cursor-pointer"
              >
                Register First Patient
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
                  <th className="py-2.5 px-4 font-semibold">UHID</th>
                  <th className="py-2.5 px-4 font-semibold">Patient Name</th>
                  <th className="py-2.5 px-4 font-semibold">Date of Birth</th>
                  <th className="py-2.5 px-4 font-semibold">Sex</th>
                  <th className="py-2.5 px-4 font-semibold">Phone (E.164)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {patients.map((p) => (
                  <tr
                    key={p.patient_id}
                    className="hover:bg-[var(--bg-canvas-soft)]/60 transition-colors"
                  >
                    <td
                      data-label="UHID"
                      className="py-3 px-4 font-mono-data text-xs font-medium text-[var(--ink)] whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {p.uhid}
                        <button
                          type="button"
                          onClick={() => handleCopyUhid(p.uhid)}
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
                      data-label="Date of Birth"
                      className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)]"
                    >
                      {p.date_of_birth?.slice(0, 10) || '—'}
                    </td>
                    <td data-label="Sex" className="py-3 px-4 text-xs text-[var(--ink-body-warm)]">
                      {p.sex || '—'}
                    </td>
                    <td
                      data-label="Phone"
                      className="py-3 px-4 font-mono-data text-xs text-[var(--ink-body-warm)]"
                    >
                      {p.phone_e164 || '—'}
                    </td>
                    <td className="cell-actions py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleInspect(p.patient_id)}
                        className="btn-outline-hairline px-3 py-1.5 md:py-1 text-xs cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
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
                Offset {pagination.offset + 1}–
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
      )}

      {/* Register Patient Sheet */}
      <Sheet
        isOpen={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register New Patient"
        subtitle="Generates unique hospital UHID-YYYYMMDD-XXXX identifier"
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
                <option value="FEMALE">FEMALE</option>
                <option value="MALE">MALE</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-phone" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Contact Phone (E.164, Optional)
            </label>
            <input
              id="reg-phone"
              type="tel"
              value={phoneE164}
              onChange={(e) => setPhoneE164(e.target.value)}
              placeholder="+919876543210"
              className="w-full h-10 px-3 text-base sm:text-sm font-mono-data bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
            <p className="m-0 text-[11px] text-[var(--ink-muted)]">
              Checked against existing hospital patients matching DOB &amp; phone to prevent duplicates.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary-orange w-full h-11 px-4 text-sm cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Generating UHID...' : 'Create Patient & Issue UHID'}
          </button>
        </form>
      </Sheet>

      {/* Patient Detail Sheet */}
      <Sheet
        isOpen={Boolean(inspectedPatient)}
        onClose={() => setInspectedPatient(null)}
        title={inspectedPatient?.full_name || 'Patient Record'}
        subtitle={inspectedPatient?.uhid}
      >
        {inspectedPatient && (
          <div className="space-y-4">
            <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl divide-y divide-[var(--hairline)]">
              {[
                ['UHID', inspectedPatient.uhid],
                ['Patient UUID', inspectedPatient.patient_id],
                ['Date of Birth', inspectedPatient.date_of_birth?.slice(0, 10)],
                ['Sex', inspectedPatient.sex || 'Not specified'],
                ['Phone', inspectedPatient.phone_e164 || 'Not specified'],
                ['Registered At', new Date(inspectedPatient.created_at).toLocaleString()],
              ].map(([k, v]) => (
                <div key={k} className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="text-[var(--ink-muted)]">{k}</span>
                  <span className="font-mono-data font-medium text-[var(--ink)] text-right break-all">
                    {v}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      {/* Admin Merge Records Sheet */}
      <Sheet
        isOpen={mergeOpen}
        onClose={() => setMergeOpen(false)}
        title="Merge Duplicate Patient Records"
        subtitle="Marks duplicate source patient as merged into master target"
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
              Master Record (Retained)
            </label>
            <select
              id="merge-target"
              required
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
            >
              <option value="">Select master target patient...</option>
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
            {merging ? 'Merging records...' : 'Confirm Merge & Audit'}
          </button>
        </form>
      </Sheet>
    </div>
  );
}
