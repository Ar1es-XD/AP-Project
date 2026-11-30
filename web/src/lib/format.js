const ROLE_LABELS = {
  BED_MANAGER: 'Bed Manager',
  FRONT_DESK: 'Front Desk',
  HOSPITAL_ADMIN: 'Hospital Admin',
  CITY_VIEWER: 'Regional Coordinator',
  NURSE: 'Nurse',
  DOCTOR: 'Doctor',
  HOUSEKEEPING: 'Housekeeping',
};

const ENUM_LABELS = {
  TERTIARY_CARE: 'Tertiary Care',
  SECONDARY_CARE: 'Secondary Care',
  PRIMARY_CARE: 'Primary Care',
  GENERAL: 'General Ward',
  ICU: 'ICU',
  STEP_DOWN: 'Step-Down',
  EMERGENCY: 'Emergency',
  PEDIATRICS: 'Pediatrics',
  OUT_OF_SERVICE: 'Out of Service',
  IN_PROGRESS: 'In Progress',
  FEMALE: 'Female',
  MALE: 'Male',
  OTHER: 'Other',
};

export function normalizePhoneInput(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[\s\-().]/g, '');
}

export function formatRoleLabel(role) {
  if (!role) return 'Staff';
  const key = String(role).toUpperCase();
  if (ROLE_LABELS[key]) return ROLE_LABELS[key];
  return formatEnumLabel(key);
}

export function formatEnumLabel(value, overrides = {}) {
  if (value === null || value === undefined || value === '') return '—';
  const key = String(value).toUpperCase();
  if (overrides[key]) return overrides[key];
  if (ENUM_LABELS[key]) return ENUM_LABELS[key];
  return String(value)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatElapsedDuration(isoDate) {
  if (!isoDate) return '—';
  const diffMs = Math.max(0, Date.now() - new Date(isoDate).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return '< 1m';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}

export function calculateAge(dob) {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - parsed.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - parsed.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getUTCDate() < parsed.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function formatDobWithAge(dob) {
  if (!dob) return '—';
  const iso = String(dob).slice(0, 10);
  const age = calculateAge(iso);
  return age !== null ? `${age}y · ${iso}` : iso;
}

export function sanitizeClinicalNote(note, bedsById = null) {
  if (!note) return '';
  return String(note).replace(
    /Released after patient transfer to (?:bed )?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi,
    (_, bedId) => {
      const resolved = bedsById?.[bedId];
      return resolved ? `Released after patient transfer to ${resolved}` : 'Released after patient transfer to another bed';
    }
  );
}
