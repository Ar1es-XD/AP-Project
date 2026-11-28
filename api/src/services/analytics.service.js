/**
 * Service to communicate with the FastAPI Erlang-C Analytics Engine.
 * Computes real-time dynamic wait-time predictions for OPD queues.
 */

const ANALYTICS_BASE_URL = process.env.ANALYTICS_URL || 'http://localhost:8000';
const ANALYTICS_SECRET = process.env.ANALYTICS_SECRET || process.env.ANALYTICS_SHARED_SECRET;

/**
 * Request predicted wait time from the Erlang-C Analytics Microservice.
 *
 * @param {Object} params
 * @param {string} params.departmentId - UUID of the department
 * @param {number} params.activeDoctors - Number of doctors currently consulting (c >= 0)
 * @param {number} params.arrivalRate - Patient arrival rate per hour (lambda >= 0)
 * @param {number} params.serviceRate - Consultation service rate per doctor/hour (mu > 0)
 * @param {number} params.queueDepth - Patients waiting ahead in queue
 * @returns {Promise<Object>} Wait time estimation object
 */
export async function getWaitTimeEstimation({
  departmentId,
  activeDoctors = 1,
  arrivalRate = 6.0,
  serviceRate = 4.0, // Default: ~15 mins per patient = 4 patients/hour
  queueDepth = 0,
}) {
  const fallbackResponse = {
    department_id: departmentId,
    expected_wait_minutes_min: Math.max(0, queueDepth * 10),
    expected_wait_minutes_max: Math.max(0, queueDepth * 15),
    probability_of_wait: queueDepth > 0 ? 0.8 : 0.0,
    system_utilization: activeDoctors > 0 ? Math.min(1.0, arrivalRate / (activeDoctors * serviceRate)) : 1.0,
    status: 'FALLBACK_LOCAL',
  };

  if (!ANALYTICS_SECRET) {
    console.warn('[Analytics Service] ANALYTICS_SECRET not configured. Using local fallback.');
    return fallbackResponse;
  }

  try {
    const payload = {
      department_id: departmentId,
      active_doctors: Number(activeDoctors),
      arrival_rate: Number(arrivalRate),
      service_rate: Number(serviceRate),
      queue_depth: Number(queueDepth),
    };

    // Use 2.5 second timeout so analytics never blocks core clinical queue operations
    const response = await fetch(`${ANALYTICS_BASE_URL}/estimate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': ANALYTICS_SECRET,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    });

    if (!response.ok) {
      console.warn(`[Analytics Service] HTTP ${response.status} from analytics service. Falling back.`);
      return fallbackResponse;
    }

    const data = await response.json();
    return data;
  } catch (err) {
    console.warn(`[Analytics Service] Failed to reach analytics engine (${err.message}). Using fallback.`);
    return fallbackResponse;
  }
}