export const ROUTE_CONFIG = [
  {
    path: '/beds',
    title: 'Bed Topology & Admissions',
    navLabel: 'Bed Topology',
    group: 'Clinical Operations',
    roles: ['BED_MANAGER', 'NURSE', 'FRONT_DESK', 'HOSPITAL_ADMIN'],
  },
  {
    path: '/waitlist',
    title: 'Admission Waitlist',
    navLabel: 'Waitlist',
    group: 'Clinical Operations',
    roles: ['BED_MANAGER', 'NURSE', 'FRONT_DESK', 'HOSPITAL_ADMIN'],
  },
  {
    path: '/patients',
    title: 'Patient Registry & UHID Intake',
    navLabel: 'Patient Registry',
    group: 'Clinical Operations',
    roles: ['FRONT_DESK', 'NURSE', 'DOCTOR', 'BED_MANAGER', 'HOSPITAL_ADMIN'],
  },
  {
    path: '/housekeeping',
    title: 'Environmental Sanitization',
    navLabel: 'Housekeeping',
    group: 'Clinical Operations',
    roles: ['HOUSEKEEPING', 'BED_MANAGER', 'HOSPITAL_ADMIN'],
  },
  {
    path: '/city',
    title: 'Regional Capacity & Referrals',
    navLabel: 'City Grid & Referrals',
    group: 'Network & Admin',
    roles: ['CITY_VIEWER', 'HOSPITAL_ADMIN', 'BED_MANAGER', 'DOCTOR', 'NURSE'],
  },
  {
    path: '/admin',
    title: 'Facility Architecture & Diagnostics',
    navLabel: 'Facility Admin',
    group: 'Network & Admin',
    roles: ['HOSPITAL_ADMIN', 'BED_MANAGER'],
  },
];

export function canAccessRoute(userRoles = [], pathname = '') {
  const cleanPath = pathname.split('?')[0];
  const match = ROUTE_CONFIG.find((r) => r.path === cleanPath);
  if (!match) return false;
  return userRoles.some((role) => match.roles.includes(role));
}

export function getDefaultRouteForRoles(userRoles = []) {
  if (
    userRoles.includes('BED_MANAGER') ||
    userRoles.includes('NURSE') ||
    userRoles.includes('FRONT_DESK') ||
    userRoles.includes('HOSPITAL_ADMIN')
  ) {
    return '/beds';
  }
  if (userRoles.includes('HOUSEKEEPING')) return '/housekeeping';
  if (userRoles.includes('DOCTOR')) return '/patients';
  if (userRoles.includes('CITY_VIEWER')) return '/city';
  return '/beds';
}
