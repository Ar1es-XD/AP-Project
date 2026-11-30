import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Plus, Buildings, Bed as BedIcon, UserCircle } from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ui/Toast';
import { formatEnumLabel, formatRoleLabel } from '../lib/format';

const BED_CHIP_TONES = {
  AVAILABLE: 'bg-[var(--status-available-bg)] text-[var(--status-available-fg)] border-[var(--status-available-border)]',
  OCCUPIED: 'bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)] border-[var(--status-critical-border)]',
  CLEANING: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border-[var(--status-warning-border)]',
  RESERVED: 'bg-[var(--status-reserved-bg)] text-[var(--status-reserved-fg)] border-[var(--status-reserved-border)]',
};

export function AdminPage() {
  const { user, roles } = useAuth();
  const { pushToast } = useToast();
  const bedInputRef = useRef(null);

  const { data: bedsData, refetch: refetchBeds } = usePolling(() => api.beds.list(), 10000);
  const beds = useMemo(() => (Array.isArray(bedsData) ? bedsData : []), [bedsData]);

  // Keep newly created wards visible immediately even before their first bed is added
  const [createdWards, setCreatedWards] = useState([]);

  const [wardName, setWardName] = useState('');
  const [wardFloor, setWardFloor] = useState('');
  const [wardType, setWardType] = useState('General');
  const [savingWard, setSavingWard] = useState(false);

  const [selectedWardId, setSelectedWardId] = useState('');
  const [bedNumber, setBedNumber] = useState('');
  const [savingBed, setSavingBed] = useState(false);

  const wards = useMemo(() => {
    const map = new Map();
    beds.forEach((b) => {
      if (!map.has(b.ward_id)) {
        map.set(b.ward_id, {
          ward_id: b.ward_id,
          name: b.ward_name,
          floor: b.floor,
          ward_type: b.ward_type,
          bedCount: 0,
          available: 0,
          occupied: 0,
          cleaning: 0,
          reserved: 0,
          beds: [],
        });
      }
      const w = map.get(b.ward_id);
      w.bedCount += 1;
      w.beds.push(b);
      if (b.status === 'AVAILABLE') w.available += 1;
      else if (b.status === 'OCCUPIED') w.occupied += 1;
      else if (b.status === 'CLEANING') w.cleaning += 1;
      else if (b.status === 'RESERVED') w.reserved += 1;
    });

    createdWards.forEach((w) => {
      if (!map.has(w.ward_id)) {
        map.set(w.ward_id, {
          ward_id: w.ward_id,
          name: w.name,
          floor: w.floor,
          ward_type: w.ward_type,
          bedCount: 0,
          available: 0,
          occupied: 0,
          cleaning: 0,
          reserved: 0,
          beds: [],
        });
      }
    });

    return Array.from(map.values());
  }, [beds, createdWards]);

  const metrics = useMemo(() => {
    const total = beds.length;
    const occupied = beds.filter((b) => b.status === 'OCCUPIED').length;
    const available = beds.filter((b) => b.status === 'AVAILABLE').length;
    const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
    return {
      wards: wards.length,
      totalBeds: total,
      available,
      occupancyPct,
    };
  }, [beds, wards.length]);

  useEffect(() => {
    if (!selectedWardId && wards.length > 0) {
      setSelectedWardId(wards[0].ward_id);
    }
  }, [wards, selectedWardId]);

  const handleCreateWard = async (e) => {
    e.preventDefault();
    if (!wardName.trim()) return;
    setSavingWard(true);
    try {
      const created = await api.admin.createWard({
        name: wardName.trim(),
        floor: wardFloor.trim() || undefined,
        wardType: wardType.trim() || undefined,
      });
      setCreatedWards((prev) => [...prev, created]);
      setSelectedWardId(created.ward_id);
      setWardName('');
      setWardFloor('');
      pushToast({
        type: 'success',
        title: `Ward "${created.name}" created`,
        message: 'You can now register beds under this care unit.',
      });
    } catch (err) {
      pushToast({ type: 'error', title: 'Failed to create ward', message: err.message });
    } finally {
      setSavingWard(false);
    }
  };

  const handleCreateBed = async (e) => {
    e.preventDefault();
    if (!selectedWardId || !bedNumber.trim()) return;
    setSavingBed(true);
    try {
      const created = await api.admin.createBed({
        wardId: selectedWardId,
        bedNumber: bedNumber.trim().toUpperCase(),
      });
      setBedNumber('');
      pushToast({
        type: 'success',
        title: `Bed ${created.bed_number} added`,
        message: 'Registered to unit capacity as Ready.',
      });
      await refetchBeds();
    } catch (err) {
      pushToast({ type: 'error', title: 'Failed to add bed', message: err.message });
    } finally {
      setSavingBed(false);
    }
  };

  const selectWardForNewBed = (wardId) => {
    setSelectedWardId(wardId);
    bedInputRef.current?.focus();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
          Facility &amp; Ward Setup
        </h2>
        <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
          Configure care units, add physical beds, and review capacity across{' '}
          {user?.hospitalName || 'this facility'}.
        </p>
      </div>

      {/* Facility Readiness Summary Strip */}
      <div className="bg-[var(--hairline)] border border-[var(--hairline)] rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px">
        {[
          { label: 'Active Facility', value: user?.hospitalName || 'Metro Memorial Hospital', isText: true },
          { label: 'Configured Wards', value: metrics.wards, tone: 'var(--ink)' },
          { label: 'Total Beds', value: metrics.totalBeds, tone: 'var(--ink)' },
          {
            label: 'Current Occupancy',
            value: `${metrics.occupancyPct}% (${metrics.available} ready)`,
            tone: 'var(--accent-orange)',
          },
        ].map((stat) => (
          <div key={stat.label} className="bg-[var(--bg-surface)] px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">{stat.label}</div>
            <div
              className={`mt-1 font-semibold truncate ${
                stat.isText ? 'text-sm text-[var(--ink)]' : 'text-xl font-mono-data'
              }`}
              style={!stat.isText ? { color: stat.tone } : undefined}
            >
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Main Split: Ward Roster Matrix + Setup Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Configured Wards & Bed Inventory Matrix */}
        <section className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(32,21,21,0.03)]">
          <div className="px-4 py-3.5 bg-[var(--bg-canvas-soft)] border-b border-[var(--hairline)] flex items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-sm font-semibold text-[var(--ink)]">
                Ward &amp; Bed Inventory
              </h3>
              <p className="m-0 text-[11px] text-[var(--ink-muted)] mt-0.5">
                Live breakdown of unit bed allocation and status distribution
              </p>
            </div>
            <span className="font-mono-data text-xs text-[var(--ink-body-warm)]">
              {wards.length} {wards.length === 1 ? 'ward' : 'wards'}
            </span>
          </div>

          {wards.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="text-sm font-semibold text-[var(--ink)]">No wards configured yet</div>
              <p className="m-0 text-xs text-[var(--ink-muted)]">
                Create a ward on the right to start registering beds for patient admission.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--hairline)]">
              {wards.map((w) => {
                const occWidth = w.bedCount > 0 ? (w.occupied / w.bedCount) * 100 : 0;
                const resWidth = w.bedCount > 0 ? (w.reserved / w.bedCount) * 100 : 0;
                const cleanWidth = w.bedCount > 0 ? (w.cleaning / w.bedCount) * 100 : 0;
                const availWidth = w.bedCount > 0 ? (w.available / w.bedCount) * 100 : 0;

                return (
                  <div key={w.ward_id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--ink)]">{w.name}</span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] text-[var(--ink-body-warm)]">
                            {formatEnumLabel(w.ward_type || 'General')}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--ink-muted)]">
                          {w.floor || 'Unspecified floor'} · {w.bedCount}{' '}
                          {w.bedCount === 1 ? 'bed' : 'beds'} total · {w.available} ready ·{' '}
                          {w.occupied} occupied
                          {w.cleaning > 0 ? ` · ${w.cleaning} cleaning` : ''}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => selectWardForNewBed(w.ward_id)}
                        className="btn-outline-hairline px-2.5 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} weight="bold" />
                        Add Bed
                      </button>
                    </div>

                    {w.bedCount > 0 && (
                      <>
                        <div className="w-full h-1.5 rounded-full bg-[var(--bg-surface-strong)] overflow-hidden flex">
                          {occWidth > 0 && (
                            <div
                              style={{ width: `${occWidth}%`, backgroundColor: 'var(--status-critical-fg)' }}
                            />
                          )}
                          {resWidth > 0 && (
                            <div
                              style={{ width: `${resWidth}%`, backgroundColor: 'var(--status-reserved-fg)' }}
                            />
                          )}
                          {cleanWidth > 0 && (
                            <div
                              style={{ width: `${cleanWidth}%`, backgroundColor: 'var(--status-warning-fg)' }}
                            />
                          )}
                          {availWidth > 0 && (
                            <div
                              style={{ width: `${availWidth}%`, backgroundColor: 'var(--status-available-fg)' }}
                            />
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {w.beds.map((b) => (
                            <span
                              key={b.bed_id}
                              className={`font-mono-data text-[11px] px-2 py-0.5 rounded-md border ${
                                BED_CHIP_TONES[b.status] ||
                                'bg-[var(--bg-canvas-soft)] text-[var(--ink-soft)] border-[var(--hairline)]'
                              }`}
                            >
                              {b.bed_number}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Provisioning Forms + Staff Context */}
        <div className="lg:col-span-5 space-y-5">
          {/* Create Ward Form */}
          <form
            onSubmit={handleCreateWard}
            className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-5 space-y-4 shadow-[0_1px_2px_rgba(32,21,21,0.03)]"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] flex items-center justify-center text-[var(--accent-orange)]">
                <Buildings size={17} />
              </div>
              <div>
                <h3 className="m-0 text-sm font-semibold text-[var(--ink)]">Create New Ward</h3>
                <p className="m-0 text-xs text-[var(--ink-muted)]">
                  Add an inpatient wing or specialized unit
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-ward-name" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Ward Name
              </label>
              <input
                id="admin-ward-name"
                type="text"
                required
                value={wardName}
                onChange={(e) => setWardName(e.target.value)}
                placeholder="e.g. Surgical Recovery Unit"
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-canvas)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="admin-ward-floor" className="block text-xs font-semibold text-[var(--ink-soft)]">
                  Floor / Wing
                </label>
                <input
                  id="admin-ward-floor"
                  type="text"
                  value={wardFloor}
                  onChange={(e) => setWardFloor(e.target.value)}
                  placeholder="4th Floor"
                  className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-canvas)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-ward-type" className="block text-xs font-semibold text-[var(--ink-soft)]">
                  Unit Type
                </label>
                <select
                  id="admin-ward-type"
                  value={wardType}
                  onChange={(e) => setWardType(e.target.value)}
                  className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-canvas)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
                >
                  <option value="General">General Ward</option>
                  <option value="ICU">ICU</option>
                  <option value="Step-Down">Step-Down</option>
                  <option value="Emergency">Emergency</option>
                  <option value="Pediatrics">Pediatrics</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingWard}
              className="btn-ink-dark w-full h-10 px-4 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus size={15} weight="bold" />
              {savingWard ? 'Creating ward...' : 'Create Ward'}
            </button>
          </form>

          {/* Add Bed Form */}
          <form
            onSubmit={handleCreateBed}
            className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-5 space-y-4 shadow-[0_1px_2px_rgba(32,21,21,0.03)]"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] flex items-center justify-center text-[var(--ink)]">
                <BedIcon size={17} />
              </div>
              <div>
                <h3 className="m-0 text-sm font-semibold text-[var(--ink)]">Add Physical Bed</h3>
                <p className="m-0 text-xs text-[var(--ink-muted)]">
                  Registers a new bed ready for immediate admission
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-bed-ward" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Target Ward
              </label>
              <select
                id="admin-bed-ward"
                required
                value={selectedWardId}
                onChange={(e) => setSelectedWardId(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-canvas)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value="">Select target ward...</option>
                {wards.map((w) => (
                  <option key={w.ward_id} value={w.ward_id}>
                    {w.name} ({w.bedCount} beds)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-bed-num" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Bed Number / Bay Code
              </label>
              <input
                ref={bedInputRef}
                id="admin-bed-num"
                type="text"
                required
                value={bedNumber}
                onChange={(e) => setBedNumber(e.target.value)}
                placeholder="e.g. SURG-B201"
                className="w-full h-10 px-3 text-base sm:text-sm font-mono-data bg-[var(--bg-canvas)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={savingBed || !selectedWardId}
              className="btn-primary-orange w-full h-10 px-4 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus size={15} weight="bold" />
              {savingBed ? 'Adding bed...' : 'Register New Bed'}
            </button>
          </form>

          {/* Active Operator Context */}
          <div className="bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
              <UserCircle size={16} className="text-[var(--accent-orange)]" />
              <span>Facility Session</span>
            </div>
            <div className="divide-y divide-[var(--hairline)] text-xs">
              {[
                ['Facility', user?.hospitalName || 'Metro Memorial Hospital'],
                ['Operator', user?.fullName || '—'],
                ['Role', roles.map(formatRoleLabel).join(', ') || '—'],
              ].map(([k, v]) => (
                <div key={k} className="py-2 flex items-center justify-between gap-3">
                  <span className="text-[var(--ink-muted)]">{k}</span>
                  <span className="font-medium text-[var(--ink)] text-right">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
