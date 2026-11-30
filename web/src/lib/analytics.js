/**
 * Regional Strain & Referral Ranking Calculations
 * Mirrors analytics/core/city_analytics.py and api/src/services/analytics.client.js.
 */

export function calculateCityStrain({
  icu_occupied = 0,
  icu_total = 0,
  opd_rho = 0,
  ward_occupied = 0,
  ward_total = 0,
}) {
  const icuRatio = icu_total > 0 ? icu_occupied / icu_total : 0;
  const opdRatio = Math.min(1.0, Math.max(0, opd_rho));
  const wardRatio = ward_total > 0 ? ward_occupied / ward_total : 0;

  const hsi = Number((0.4 * icuRatio + 0.3 * opdRatio + 0.3 * wardRatio).toFixed(4));

  let category = 'NORMAL';
  if (hsi >= 0.85) category = 'CRITICAL';
  else if (hsi >= 0.7) category = 'HIGH';
  else if (hsi >= 0.5) category = 'ELEVATED';

  return {
    strain_index_hsi: hsi,
    severity_category: category,
    is_emergency: hsi >= 0.85,
    components: {
      icu_ratio: Number(icuRatio.toFixed(4)),
      opd_ratio: Number(opdRatio.toFixed(4)),
      ward_ratio: Number(wardRatio.toFixed(4)),
    },
  };
}

export function rankReferralCandidates({ originHospitalId, facilities = [], alpha = 0.1 }) {
  return facilities
    .filter((f) => f.hospital_id !== originHospitalId && Number(f.available_beds || 0) > 0)
    .map((f, index) => {
      // Deterministic proxy distance (km) when geo-coordinates are absent from v_hospital_capacity
      const estDistanceKm = (index + 1) * 4.5;
      const freeBeds = Number(f.available_beds || 0);
      const score = Number((freeBeds / (1 + alpha * estDistanceKm)).toFixed(2));
      return {
        ...f,
        free_beds: freeBeds,
        score,
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function formatRelativeTime(isoDate) {
  if (!isoDate) return '—';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatTimeRemaining(isoDate) {
  if (!isoDate) return null;
  const diffMs = new Date(isoDate).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalMins = Math.floor(diffMs / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  if (totalMins >= 60) {
    return `${Math.floor(totalMins / 60)}h ${totalMins % 60}m remaining`;
  }
  return `${String(totalMins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;
}
