import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerPatientSchema } from '../src/controllers/patient.controller.js';

describe('Patient Registration Schema Validation', () => {
  it('accepts and normalizes formatted E.164 phone numbers with spaces, dashes, or parentheses', () => {
    const parsed = registerPatientSchema.parse({
      fullName: 'Aarpan Lohora',
      dateOfBirth: '2005-03-13',
      sex: 'MALE',
      phoneE164: '+91 93484 78990',
    });
    assert.equal(parsed.phoneE164, '+919348478990');
    assert.equal(parsed.fullName, 'Aarpan Lohora');
  });

  it('treats blank optional phone strings as undefined', () => {
    const parsed = registerPatientSchema.parse({
      fullName: 'Elena Patel',
      dateOfBirth: '1988-07-15',
      sex: 'FEMALE',
      phoneE164: '   ',
    });
    assert.equal(parsed.phoneE164, undefined);
  });

  it('rejects non-numeric phone strings with actionable feedback', () => {
    const res = registerPatientSchema.safeParse({
      fullName: 'Elena Patel',
      dateOfBirth: '1988-07-15',
      phoneE164: 'not-a-phone',
    });
    assert.equal(res.success, false);
    assert.match(res.error.issues[0].message, /valid phone number/i);
  });

  it('rejects future or invalid calendar dates of birth', () => {
    const future = registerPatientSchema.safeParse({
      fullName: 'Future Patient',
      dateOfBirth: '2099-01-01',
    });
    assert.equal(future.success, false);

    const invalidCal = registerPatientSchema.safeParse({
      fullName: 'Bad Date Patient',
      dateOfBirth: '2005-02-31',
    });
    assert.equal(invalidCal.success, false);
  });
});
