import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Pulse, Buildings, Bed as BedIcon } from '@phosphor-icons/react';
import { api } from '../lib/apiClient';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/Toast';

export function AdminPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();

  const { data: bedsData, refetch: refetchBeds } = usePolling(() => api.beds.list(), 10000);
  const beds = useMemo(() => (Array.isArray(bedsData) ? bedsData : []), [bedsData]);

  // Keep newly created wards visible immediately even before they have their first bed
  const [createdWards, setCreatedWards] = useState([]);

  const [wardName, setWardName] = useState('');
  const [wardFloor, setWardFloor] = useState('');
  const [wardType, setWardType] = useState('General');
  const [savingWard, setSavingWard] = useState(false);

  const [selectedWardId, setSelectedWardId] = useState('');
  const [bedNumber, setBedNumber] = useState('');
  const [savingBed, setSavingBed] = useState(false);

  const [health, setHealth] = useState(null);

  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch(() => setHealth({ status: 'error' }));
  }, []);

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
        });
      }
      map.get(b.ward_id).bedCount += 1;
    });
    createdWards.forEach((w) => {
      if (!map.has(w.ward_id)) {
        map.set(w.ward_id, {
          ward_id: w.ward_id,
          name: w.name,
          floor: w.floor,
          ward_type: w.ward_type,
          bedCount: 0,
        });
      }
    });
    return Array.from(map.values());
  }, [beds, createdWards]);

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
        message: 'You can now provision beds inside this ward.',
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
        title: `Bed ${created.bed_number} provisioned`,
        message: 'Added to active ward pool as AVAILABLE.',
      });
      await refetchBeds();
    } catch (err) {
      pushToast({ type: 'error', title: 'Failed to add bed', message: err.message });
    } finally {
      setSavingBed(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="m-0 text-xl font-semibold tracking-tight text-[var(--ink)]">
          Facility Architecture &amp; Diagnostics
        </h2>
        <p className="m-0 mt-1 text-xs text-[var(--ink-body-warm)]">
          Provision clinical wards and physical beds within {user?.hospitalName || 'your facility'}.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Ward Card */}
        <form
          onSubmit={handleCreateWard}
          className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Buildings size={18} className="text-[var(--accent-orange)]" />
            <h3 className="m-0 text-base font-semibold text-[var(--ink)]">Provision New Ward</h3>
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
              placeholder="e.g. Surgical Step-Down Unit"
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
                Clinical Classification
              </label>
              <select
                id="admin-ward-type"
                value={wardType}
                onChange={(e) => setWardType(e.target.value)}
                className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--bg-canvas)] text-[var(--ink)] border border-[var(--hairline-strong)] rounded-lg"
              >
                <option value="General">General</option>
                <option value="ICU">ICU</option>
                <option value="Pediatric">Pediatric</option>
                <option value="Emergency">Emergency</option>
                <option value="Step-Down">Step-Down</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingWard}
            className="btn-primary-orange h-10 px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 w-full sm:w-auto justify-center"
          >
            <Plus size={15} weight="bold" />
            {savingWard ? 'Creating Ward...' : 'Create Ward'}
          </button>
        </form>

        {/* Provision Bed Card */}
        <form
          onSubmit={handleCreateBed}
          className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <BedIcon size={18} className="text-[var(--ink)]" />
            <h3 className="m-0 text-base font-semibold text-[var(--ink)]">Add Physical Bed</h3>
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
              <option value="">Select ward...</option>
              {wards.map((w) => (
                <option key={w.ward_id} value={w.ward_id}>
                  {w.name} ({w.ward_type || 'Ward'} · {w.bedCount} beds)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-bed-num" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Bed Code
            </label>
            <input
              id="admin-bed-num"
              type="text"
              required
              value={bedNumber}
              onChange={(e) => setBedNumber(e.target.value)}
              placeholder="e.g. ICU-B05"
              className="w-full h-10 px-3 text-base sm:text-sm font-mono-data uppercase placeholder:normal-case bg-[var(--bg-canvas)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] border border-[var(--hairline-strong)] rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={savingBed || !selectedWardId}
            className="btn-ink-dark h-10 px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 w-full sm:w-auto justify-center"
          >
            <Plus size={15} />
            {savingBed ? 'Provisioning Bed...' : 'Provision Bed'}
          </button>
        </form>
      </div>

      {/* Ward Census + API Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-[var(--bg-surface-strong)] border-b border-[var(--hairline)] text-xs font-semibold text-[var(--ink)]">
            Active Ward Directory
          </div>
          <div className="divide-y divide-[var(--hairline)]">
            {wards.length === 0 ? (
              <div className="p-6 text-xs text-[var(--ink-muted)] text-center">
                No wards registered yet.
              </div>
            ) : (
              wards.map((w) => (
                <div key={w.ward_id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-[var(--ink)]">{w.name}</div>
                    <div className="text-xs text-[var(--ink-muted)]">
                      {w.floor || 'Unspecified floor'} · {w.ward_type || 'General'}
                    </div>
                  </div>
                  <span className="font-mono-data text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] text-[var(--ink)]">
                    {w.bedCount} beds
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[var(--bg-canvas-soft)] border border-[var(--hairline)] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
              <Pulse size={16} className="text-[var(--accent-orange)]" />
              Backend Service Diagnostics
            </span>
            <Badge status={health?.status === 'ok' ? 'HEALTHY' : 'WARNING'} label={health?.status || 'loading'} />
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-lg divide-y divide-[var(--hairline)] text-xs">
            {[
              ['Service', health?.service || 'hospital-management-core-api'],
              ['Uptime', health?.uptime_seconds != null ? `${health.uptime_seconds}s` : '—'],
              ['Facility ID', user?.hospitalId || '—'],
              ['Staff User ID', user?.userId || '—'],
            ].map(([k, v]) => (
              <div key={k} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-[var(--ink-muted)] shrink-0">{k}</span>
                <span className="font-mono-data text-[var(--ink)] truncate min-w-0 text-right">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
