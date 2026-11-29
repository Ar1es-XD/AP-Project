import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchReferral, updateReferralStatus } from '../src/services/city.service.js';
import { BadRequestError, ForbiddenError } from '../src/lib/errors.js';

test('dispatchReferral rejects referral where origin and destination are the same', async () => {
  const sameHospitalId = '11111111-1111-1111-1111-111111111111';

  await assert.rejects(
    async () => {
      await dispatchReferral({
        originHospitalId: sameHospitalId,
        destinationHospitalId: sameHospitalId,
        patientId: '22222222-2222-2222-2222-222222222222',
        reason: 'Requires ICU bed transfer',
      });
    },
    (err) => {
      assert.ok(err instanceof BadRequestError);
      assert.match(err.message, /different hospital facility/);
      return true;
    }
  );
});

test('dispatchReferral rejects missing required parameters', async () => {
  await assert.rejects(
    async () => {
      await dispatchReferral({
        originHospitalId: null,
        destinationHospitalId: '22222222-2222-2222-2222-222222222222',
        patientId: '33333333-3333-3333-3333-333333333333',
        reason: '',
      });
    },
    (err) => {
      assert.ok(err instanceof BadRequestError);
      return true;
    }
  );
});
