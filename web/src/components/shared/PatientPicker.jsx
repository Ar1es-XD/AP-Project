import React, { useState, useEffect } from 'react';
import { MagnifyingGlass, UserCheck, X } from '@phosphor-icons/react';
import { api } from '../../lib/apiClient';
import { formatEnumLabel } from '../../lib/format';

/**
 * Reusable live hospital patient search & selection control.
 * Calls GET /api/v1/patients/search with debounced query.
 */
export function PatientPicker({ selectedPatient, onSelect, label = 'Patient' }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (selectedPatient) return undefined;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const trimmed = query.trim();
        const isUhid = /^UHID-/i.test(trimmed);
        const res = await api.patients.search({
          ...(isUhid ? { uhid: trimmed } : { q: trimmed }),
          limit: 8,
        });
        if (!cancelled) {
          setResults(res?.data || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedPatient]);

  if (selectedPatient) {
    return (
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-[var(--ink-soft)]">{label}</span>
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[var(--bg-canvas-soft)] border border-[var(--hairline-strong)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserCheck size={18} className="text-[var(--status-available-fg)] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--ink)] truncate">
                {selectedPatient.full_name}
              </div>
              <div className="text-xs font-mono-data text-[var(--ink-muted)] truncate">
                {selectedPatient.uhid}
                {selectedPatient.sex ? ` · ${formatEnumLabel(selectedPatient.sex)}` : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label="Clear selected patient"
            className="btn-outline-hairline px-2 py-1 text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X size={12} />
            Change
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label
        htmlFor="patient-picker-input"
        className="block text-xs font-semibold text-[var(--ink-soft)]"
      >
        {label}
      </label>

      <div className="relative">
        <MagnifyingGlass
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none"
        />
        <input
          id="patient-picker-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by full name, UHID-..., or phone"
          className="w-full h-10 pl-9 pr-3 text-base sm:text-sm bg-[var(--bg-surface)] text-[var(--ink)] placeholder:text-[var(--ink-muted-soft)] border border-[var(--hairline-strong)] rounded-lg"
        />
      </div>

      {error && (
        <p className="m-0 text-xs text-[var(--status-critical-fg)]">{error}</p>
      )}

      <div className="border border-[var(--hairline)] rounded-lg bg-[var(--bg-surface)] max-h-48 overflow-y-auto divide-y divide-[var(--hairline-soft)]">
        {loading ? (
          <div className="p-3 space-y-2">
            <div className="skeleton-bar h-4 w-44" />
            <div className="skeleton-bar h-4 w-36" />
          </div>
        ) : results.length === 0 ? (
          <div className="px-3 py-4 text-xs text-[var(--ink-muted)] text-center">
            No active patients matched "{query || 'recent records'}". Register a patient first if needed.
          </div>
        ) : (
          results.map((p) => (
            <button
              key={p.patient_id}
              type="button"
              onClick={() => onSelect(p)}
              className="w-full text-left px-3.5 py-2.5 bg-transparent hover:bg-[var(--bg-canvas-soft)] transition-colors flex items-center justify-between gap-3 border-none cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--ink)] truncate">{p.full_name}</div>
                <div className="text-[11px] font-mono-data text-[var(--ink-muted)]">
                  {p.uhid} · DOB {p.date_of_birth?.slice(0, 10)}
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-orange)] shrink-0">
                Select
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
