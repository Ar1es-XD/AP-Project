import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalyticsClient } from '../src/services/analytics.client.js';

test('AnalyticsClient computes correct mathematical fallback when service is offline', async () => {
  // Point client to non-existent port to force immediate offline fallback
  const client = new AnalyticsClient('http://127.0.0.1:59999', 'test-secret', 100);

  const fallbackResult = await client.calculateCityStrain({
    icu_occupied: 9,
    icu_total: 10,       // 0.90 * 0.4 = 0.36
    opd_rho: 0.80,       // 0.80 * 0.3 = 0.24
    ward_occupied: 85,
    ward_total: 100,     // 0.85 * 0.3 = 0.255 -> total = 0.855
  });

  assert.equal(fallbackResult.is_fallback, true);
  assert.equal(fallbackResult.strain_index_hsi, 0.855);
  assert.equal(fallbackResult.severity_category, 'CRITICAL');
});

test('AnalyticsClient referral recommendation fallback ranks highest capacity facility', async () => {
  const client = new AnalyticsClient('http://127.0.0.1:59999', 'test-secret', 100);

  const candidates = [
    { hospital_id: 'hosp-1', free_beds: 5 },
    { hospital_id: 'hosp-2', free_beds: 15 },
    { hospital_id: 'hosp-3', free_beds: 0 },
  ];

  const result = await client.recommendReferral({
    origin_hospital_id: 'origin-1',
    origin_hsi: 0.88,
    candidate_hospitals: candidates,
  });

  assert.equal(result.is_fallback, true);
  assert.equal(result.recommended_hospital_id, 'hosp-2');
  assert.equal(result.score, 15);
});
