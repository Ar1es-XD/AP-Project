const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', body, headers = {}, signal, ...rest } = options;
  const token = localStorage.getItem('auth_token');

  const requestHeaders = {
    Accept: 'application/json',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  const config = {
    method,
    headers: requestHeaders,
    signal,
    ...rest,
  };

  if (body !== undefined) {
    config.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const response = await fetch(`${API_ORIGIN}${endpoint}`, config);
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const detailMessages = Array.isArray(data?.error?.details)
      ? data.error.details.map((d) => d?.message).filter(Boolean)
      : [];
    const rawMsg = data?.error?.message || data?.message;
    const errorMessage =
      detailMessages.length > 0
        ? detailMessages.join('. ')
        : rawMsg && rawMsg !== 'Invalid request payload or query parameters'
        ? rawMsg
        : `Please review the entered fields (HTTP ${response.status})`;

    const error = new Error(errorMessage);
    error.status = response.status;
    error.code = data?.error?.code || 'Request_Error';
    error.details = data?.error?.details || null;
    error.data = data;

    if (response.status === 401 && !endpoint.includes('/auth/login')) {
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }

    throw error;
  }

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const cacheHit = response.headers.get('X-Cache') === 'HIT';
    if (cacheHit) {
      return { ...data, _idempotentReplay: true };
    }
  }

  return data;
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const api = {
  health: () => apiRequest('/health'),

  auth: {
    login: (email, password) =>
      apiRequest('/api/v1/auth/login', {
        method: 'POST',
        body: { email, password },
      }),
    me: () => apiRequest('/api/v1/auth/me'),
    logout: () =>
      apiRequest('/api/v1/auth/logout', {
        method: 'POST',
      }),
  },

  patients: {
    search: (params = {}) =>
      apiRequest(`/api/v1/patients/search${buildQuery(params)}`),
    getById: (id) => apiRequest(`/api/v1/patients/${encodeURIComponent(id)}`),
    register: (payload) =>
      apiRequest('/api/v1/patients', {
        method: 'POST',
        body: payload,
      }),
    merge: (sourcePatientId, targetPatientId) =>
      apiRequest('/api/v1/patients/merge', {
        method: 'POST',
        body: { sourcePatientId, targetPatientId },
      }),
  },

  beds: {
    list: (params = {}) => apiRequest(`/beds${buildQuery(params)}`),
    admit: (bedId, { patientId, notes }) =>
      apiRequest(`/beds/${encodeURIComponent(bedId)}/admit`, {
        method: 'POST',
        body: { patientId, notes },
      }),
    discharge: (bedId) =>
      apiRequest(`/beds/${encodeURIComponent(bedId)}/discharge`, {
        method: 'POST',
      }),
    transfer: (bedId, { newBedId, notes }) =>
      apiRequest(`/beds/${encodeURIComponent(bedId)}/transfer`, {
        method: 'POST',
        body: { newBedId, notes },
      }),
  },

  waitlist: {
    list: () => apiRequest('/waitlist'),
    add: ({ patientId, preferredWardId, priority, notes }) =>
      apiRequest('/waitlist', {
        method: 'POST',
        body: { patientId, preferredWardId, priority, notes },
      }),
  },

  housekeeping: {
    list: () => apiRequest('/housekeeping'),
    complete: (taskId) =>
      apiRequest(`/housekeeping/${encodeURIComponent(taskId)}/complete`, {
        method: 'POST',
      }),
  },

  admin: {
    createWard: ({ name, floor, wardType }) =>
      apiRequest('/admin/wards', {
        method: 'POST',
        body: { name, floor, wardType },
      }),
    createBed: ({ wardId, bedNumber }) =>
      apiRequest('/admin/beds', {
        method: 'POST',
        body: { wardId, bedNumber },
      }),
  },

  city: {
    capacity: (params = {}) =>
      apiRequest(`/api/v1/city/capacity${buildQuery(params)}`),
    listReferrals: (params = {}) =>
      apiRequest(`/api/v1/city/referrals${buildQuery(params)}`),
    dispatchReferral: (payload, idempotencyKey = crypto.randomUUID()) =>
      apiRequest('/api/v1/city/referrals', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: payload,
      }),
    updateReferralStatus: (id, { status, notes }) =>
      apiRequest(`/api/v1/city/referrals/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: { status, notes },
      }),
  },
};
