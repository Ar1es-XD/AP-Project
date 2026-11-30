import { logger } from '../lib/logger.js';

const ANALYTICS_URL =
  process.env.ANALYTICS_URL || (process.env.VERCEL ? '' : 'http://localhost:8000');
const ANALYTICS_SECRET = process.env.ANALYTICS_SECRET || process.env.ANALYTICS_SHARED_SECRET || 'dev-analytics-secret';
const DEFAULT_TIMEOUT_MS = 2500;

/**
 * HTTP Client to the Python FastAPI Analytics Microservice.
 * Includes automatic timeout management, shared secret headers, and graceful fallbacks.
 */
export class AnalyticsClient {
  constructor(baseUrl = ANALYTICS_URL, secret = ANALYTICS_SECRET, timeoutMs = DEFAULT_TIMEOUT_MS) {
    this.baseUrl = (baseUrl || '').replace(/\/$/, '');
    this.secret = secret;
    this.timeoutMs = timeoutMs;
  }

  async #request(endpoint, options = {}) {
    if (!this.baseUrl) {
      throw new Error('Analytics URL not configured in serverless mode');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `${this.baseUrl}${endpoint}`;
      const headers = {
        'Content-Type': 'application/json',
        'x-analytics-secret': this.secret,
        'x-internal-secret': this.secret,
        ...(options.headers || {}),
      };

      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Analytics service responded with status ${response.status}`);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Health check on FastAPI analytics service.
   */
  async getHealth() {
    try {
      return await this.#request('/health', { method: 'GET' });
    } catch (err) {
      logger.warn({ err: err.message }, 'Analytics microservice health check failed');
      return { status: 'degraded', error: err.message };
    }
  }

  /**
   * Calculates Regional Healthcare Strain Index (HSI).
   * Falls back gracefully to in-process calculation if microservice is unavailable.
   */
  async calculateCityStrain({ icu_occupied, icu_total, opd_rho, ward_occupied, ward_total }) {
    try {
      return await this.#request('/analytics/city/strain', {
        method: 'POST',
        body: JSON.stringify({
          icu_occupied,
          icu_total,
          opd_rho,
          ward_occupied,
          ward_total,
        }),
      });
    } catch (err) {
      logger.warn({ err: err.message }, 'Calling Python analytics service failed; using local mathematical fallback');

      // Local mathematical fallback
      const icuRatio = icu_total > 0 ? icu_occupied / icu_total : 0;
      const opdRatio = Math.min(1.0, Math.max(0, opd_rho || 0));
      const wardRatio = ward_total > 0 ? ward_occupied / ward_total : 0;

      const hsi = Number((0.4 * icuRatio + 0.3 * opdRatio + 0.3 * wardRatio).toFixed(4));
      let category = 'NORMAL';
      if (hsi >= 0.85) category = 'CRITICAL';
      else if (hsi >= 0.70) category = 'HIGH';
      else if (hsi >= 0.50) category = 'ELEVATED';

      return {
        strain_index_hsi: hsi,
        severity_category: category,
        components: {
          icu_ratio: Number(icuRatio.toFixed(4)),
          opd_ratio: Number(opdRatio.toFixed(4)),
          ward_ratio: Number(wardRatio.toFixed(4)),
        },
        is_fallback: true,
      };
    }
  }

  /**
   * Requests optimal referral destination hospital recommendation.
   * Falls back to highest capacity candidate if Python engine is unavailable.
   */
  async recommendReferral({ origin_hospital_id, origin_hsi, candidate_hospitals = [] }) {
    try {
      return await this.#request('/analytics/city/recommend-referral', {
        method: 'POST',
        body: JSON.stringify({
          origin_hospital_id,
          origin_hsi,
          candidate_hospitals,
        }),
      });
    } catch (err) {
      logger.warn({ err: err.message }, 'Referral recommendation engine offline; using capacity fallback heuristic');

      // Local heuristic fallback: select candidate with highest free beds
      const validCandidates = candidate_hospitals.filter((c) => (c.free_beds || 0) > 0);
      if (validCandidates.length === 0) {
        return {
          recommended_hospital_id: null,
          score: 0,
          transfer_reason: 'No candidate facility has verified available bed capacity',
          is_fallback: true,
        };
      }

      validCandidates.sort((a, b) => (b.free_beds || 0) - (a.free_beds || 0));
      const best = validCandidates[0];

      return {
        recommended_hospital_id: best.hospital_id,
        score: best.free_beds,
        transfer_reason: `Selected facility with maximum bed surplus (${best.free_beds} beds free) [Fallback]`,
        is_fallback: true,
      };
    }
  }
}

export const analyticsClient = new AnalyticsClient();
