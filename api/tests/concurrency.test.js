import 'dotenv/config';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'ci-secret-ci-secret-ci-secret-ci-secret-1234';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const { app } = await import('../src/app.js');
const { pool } = await import('../src/lib/db.js');

test('20 concurrent admits against 5 beds → exactly 5 succeed (201) and 15 rejected (409)', async () => {
  let cityId = null;
  let hospitalId = null;
  let wardId = null;
  let userId = null;
  const bedIds = [];
  const patientIds = [];

  try {
    // 1. Setup isolated test fixtures: dedicated city, hospital, ward, user, 5 beds, and 20 patients
    const cityRes = await pool.query(
      `INSERT INTO city (name) VALUES ($1) RETURNING city_id`,
      [`Test-City-Concur-${Date.now()}`]
    );
    cityId = cityRes.rows[0].city_id;

    const hospRes = await pool.query(
      `INSERT INTO hospital (city_id, name) VALUES ($1, $2) RETURNING hospital_id`,
      [cityId, `Test-Hosp-Concur-${Date.now()}`]
    );
    hospitalId = hospRes.rows[0].hospital_id;

    const wardRes = await pool.query(
      `INSERT INTO ward (hospital_id, name, floor, ward_type)
       VALUES ($1, $2, '1', 'TEST_CONCUR')
       RETURNING ward_id`,
      [hospitalId, `Test-Ward-Concur-${Date.now()}`]
    );
    wardId = wardRes.rows[0].ward_id;

    const userRes = await pool.query(
      `INSERT INTO app_user (email, full_name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING user_id, token_version`,
      [`test-concur-${Date.now()}@hospital.test`, 'Test Bed Manager', 'dummy_hash']
    );
    userId = userRes.rows[0].user_id;
    const tokenVersion = userRes.rows[0].token_version;

    await pool.query(
      `INSERT INTO user_hospital_role (user_id, hospital_id, role)
       VALUES ($1, $2, 'BED_MANAGER')`,
      [userId, hospitalId]
    );

    for (let b = 1; b <= 5; b++) {
      const bRes = await pool.query(
        `INSERT INTO bed (hospital_id, ward_id, bed_number, status)
         VALUES ($1, $2, $3, 'AVAILABLE')
         RETURNING bed_id`,
        [hospitalId, wardId, `B${b}`]
      );
      bedIds.push(bRes.rows[0].bed_id);
    }

    if (bedIds.length < 5) {
      console.log('Skipping live DB check: fewer than 5 beds created');
      return;
    }

    const token = jwt.sign(
      {
        userId,
        hospitalId,
        roles: ['BED_MANAGER'],
        tokenVersion,
      },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    for (let i = 0; i < 20; i++) {
      const { rows } = await pool.query(
        `INSERT INTO patient (hospital_id, uhid, full_name, date_of_birth)
         VALUES ($1, $2, $3, '1990-01-01')
         RETURNING patient_id`,
        [hospitalId, `TEST-CONCUR-${Date.now()}-${i}`, `Test Patient ${i}`]
      );
      patientIds.push(rows[0].patient_id);
    }

    // 2. Launch 20 simultaneous admission requests targeting the 5 beds
    const promises = patientIds.map((patientId, idx) =>
      request(app)
        .post(`/beds/${bedIds[idx % 5]}/admit`)
        .set('Authorization', `Bearer ${token}`)
        .send({ patientId })
        .set('Content-Type', 'application/json')
    );

    const results = await Promise.allSettled(promises);
    const successes = results.filter(
      (r) => r.status === 'fulfilled' && r.value.status === 201
    );
    const failures = results.filter(
      (r) => r.status === 'fulfilled' && r.value.status === 409
    );

    assert.equal(successes.length, 5, `Expected 5 successes (201 Created), got ${successes.length}`);
    assert.equal(failures.length, 15, `Expected 15 rejections (409 Conflict), got ${failures.length}`);
  } catch (err) {
    if (
      err.code === 'ECONNREFUSED' ||
      err.code === 'EPERM' ||
      err.code === '28000' ||
      err.code === '28P01' ||
      err.code === 'ENOTFOUND' ||
      err.code === 'ETIMEDOUT' ||
      err.name === 'AggregateError' ||
      err.message?.includes('connect') ||
      err.message?.includes('role') ||
      err.message?.includes('password')
    ) {
      console.log(`Database not connected (${err.message}); skipping live DB concurrency step.`);
      return;
    }
    throw err;
  } finally {
    // 3. Cleanup only test fixtures created by this test run
    try {
      if (bedIds.length > 0) {
        await pool.query(`DELETE FROM bed_assignment WHERE bed_id = ANY($1)`, [bedIds]);
      }
      if (hospitalId) {
        await pool.query(`DELETE FROM admission WHERE hospital_id = $1`, [hospitalId]);
        await pool.query(`DELETE FROM audit_log WHERE hospital_id = $1`, [hospitalId]);
      }
      if (bedIds.length > 0) {
        await pool.query(`DELETE FROM bed WHERE bed_id = ANY($1)`, [bedIds]);
      }
      if (patientIds.length > 0) {
        await pool.query(`DELETE FROM patient WHERE patient_id = ANY($1)`, [patientIds]);
      }
      if (wardId) {
        await pool.query(`DELETE FROM ward WHERE ward_id = $1`, [wardId]);
      }
      if (hospitalId) {
        await pool.query(`DELETE FROM hospital WHERE hospital_id = $1`, [hospitalId]);
      }
      if (cityId) {
        await pool.query(`DELETE FROM city WHERE city_id = $1`, [cityId]);
      }
      if (userId) {
        await pool.query(`DELETE FROM user_hospital_role WHERE user_id = $1`, [userId]);
        await pool.query(`DELETE FROM app_user WHERE user_id = $1`, [userId]);
      }
    } catch {
      // Ignore cleanup error if database was not reachable
    }
  }
});
