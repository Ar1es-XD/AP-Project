import crypto from 'node:crypto';
import { query, withTransaction } from '../lib/db.js';
import { logAudit, writeAudit } from '../lib/audit.js';
import { BadRequestError, NotFoundError, ConflictError } from '../lib/errors.js';
import { emitDomainEvent, DOMAIN_EVENTS } from '../lib/events.js';

/**
 * Generates an atomic, human-readable Unique Hospital Identification Number (UHID).
 * Format: UHID-YYYYMMDD-XXXX (e.g. UHID-20261129-A7B2)
 */
export async function generateUHID(hospitalId, client = null) {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const executor = client ? client.query.bind(client) : query;

  for (let attempt = 0; attempt < 5; attempt++) {
    const randomHex = crypto.randomBytes(2).toString('hex').toUpperCase();
    const candidateUHID = `UHID-${dateStr}-${randomHex}`;

    const check = await executor(
      `SELECT 1 FROM patient WHERE hospital_id = $1 AND uhid = $2`,
      [hospitalId, candidateUHID]
    );

    if (check.rows.length === 0) {
      return candidateUHID;
    }
  }

  // Fallback high-entropy UHID
  return `UHID-${dateStr}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

/**
 * Register a new patient in the hospital registry.
 * Validates duplication, generates UHID, and logs immutable audit trail.
 */
export async function registerPatient({
  hospitalId,
  fullName,
  dateOfBirth,
  sex = null,
  phoneE164 = null,
  actorId = null,
  requestId = null,
  allowDuplicatePhone = false,
}) {
  if (!hospitalId || !fullName || !dateOfBirth) {
    throw new BadRequestError('hospitalId, fullName, and dateOfBirth are mandatory');
  }

  return withTransaction(async (client) => {
    // 1. Check for duplicate patient in the same hospital
    if (phoneE164) {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [JSON.stringify([hospitalId.toLowerCase(), phoneE164, dateOfBirth])]);
      const duplicateRes = await client.query(
        `SELECT patient_id, uhid, full_name, date_of_birth, phone_e164
         FROM patient
         WHERE hospital_id = $1 AND phone_e164 = $2 AND date_of_birth = $3`,
        [hospitalId, phoneE164, dateOfBirth]
      );

      if (duplicateRes.rows.length > 0 && !allowDuplicatePhone) {
        const existing = duplicateRes.rows[0];
        const err = new ConflictError(
          `A patient with phone ${phoneE164} and DOB ${dateOfBirth} is already registered as ${existing.uhid} (${existing.full_name}).`
        );
        err.code = 'Duplicate_Patient_Detected';
        err.details = { existingPatient: existing };
        throw err;
      }
    }

    const uhid = await generateUHID(hospitalId, client);

    const insertRes = await client.query(
      `INSERT INTO patient (
        hospital_id, uhid, full_name, date_of_birth, sex, phone_e164, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING patient_id, hospital_id, uhid, full_name, date_of_birth, sex, phone_e164, created_at`,
      [hospitalId, uhid, fullName.trim(), dateOfBirth, sex, phoneE164, actorId]
    );

    const patient = insertRes.rows[0];

    await writeAudit(client, {
      actorId,
      hospitalId,
      action: 'PATIENT_REGISTER',
      entityType: 'PATIENT',
      entityId: patient.patient_id,
      after: {
        uhid: patient.uhid,
        full_name: patient.full_name,
        date_of_birth: patient.date_of_birth,
      },
      requestId,
    });

    emitDomainEvent(DOMAIN_EVENTS.PATIENT_REGISTERED, {
      patientId: patient.patient_id,
      hospitalId,
      uhid: patient.uhid,
    });

    return patient;
  });
}

/**
 * Search patients within a hospital scope.
 * Supports partial match on name, phone, or exact match on UHID.
 */
export async function searchPatients({
  hospitalId,
  searchTerm = '',
  phone = '',
  uhid = '',
  limit = 20,
  offset = 0,
}) {
  if (!hospitalId) {
    throw new BadRequestError('hospitalId is required for patient search');
  }

  const conditions = ['p.hospital_id = $1', 'p.merged_into IS NULL'];
  const params = [hospitalId];
  let paramIdx = 2;

  if (uhid) {
    conditions.push(`p.uhid = $${paramIdx++}`);
    params.push(uhid.trim().toUpperCase());
  } else if (phone) {
    const compactPhone = phone.trim().replace(/[\s\-().]/g, '');
    conditions.push(`p.phone_e164 LIKE $${paramIdx++}`);
    params.push(`%${compactPhone}%`);
  } else if (searchTerm) {
    const rawTerm = searchTerm.trim();
    const term = `%${rawTerm}%`;
    const compactDigits = rawTerm.replace(/[\s\-().]/g, '');
    if (compactDigits && compactDigits !== rawTerm && /^[\d+\s\-().]+$/.test(rawTerm)) {
      conditions.push(
        `(p.full_name ILIKE $${paramIdx} OR p.uhid ILIKE $${paramIdx} OR p.phone_e164 LIKE $${paramIdx + 1})`
      );
      params.push(term, `%${compactDigits}%`);
      paramIdx += 2;
    } else {
      conditions.push(`(p.full_name ILIKE $${paramIdx} OR p.uhid ILIKE $${paramIdx} OR p.phone_e164 LIKE $${paramIdx})`);
      params.push(term);
      paramIdx++;
    }
  }

  const limitParam = `$${paramIdx++}`;
  const offsetParam = `$${paramIdx++}`;
  params.push(limit, offset);

  const sql = `
    WITH matches AS (SELECT p.patient_id, p.hospital_id, p.uhid, p.full_name, p.date_of_birth, p.sex, p.phone_e164, p.created_at
    FROM patient p
    WHERE ${conditions.join(' AND ')}
    ), page AS (
      SELECT * FROM matches ORDER BY created_at DESC, patient_id
      LIMIT ${limitParam} OFFSET ${offsetParam}
    )
    SELECT page.*, counts.total_matches
    FROM (SELECT count(*) AS total_matches FROM matches) counts LEFT JOIN page ON true
    ORDER BY page.created_at DESC, page.patient_id
  `;

  const res = await query(sql, params);
  const total = res.rows.length > 0 ? Number.parseInt(res.rows[0].total_matches, 10) : 0;

  const patients = res.rows.filter(row => row.patient_id).map((row) => {
    const { total_matches, ...patientData } = row;
    return patientData;
  });

  return {
    total,
    limit,
    offset,
    patients,
  };
}

/**
 * Retrieve patient by ID ensuring strict tenant isolation.
 */
export async function getPatientById(patientId, hospitalId) {
  if (!hospitalId) throw new BadRequestError('Hospital scope required');
  const res = await query(
    `SELECT patient_id, hospital_id, uhid, full_name, date_of_birth, sex, phone_e164, merged_into, created_at
     FROM patient
     WHERE patient_id = $1`,
    [patientId]
  );

  const patient = res.rows[0];
  if (!patient) {
    throw new NotFoundError(`Patient with ID ${patientId} not found`);
  }

  if (patient.hospital_id !== hospitalId) {
    throw new BadRequestError('Access denied: Patient belongs to another hospital facility');
  }

  return patient;
}

/**
 * Merges duplicate patient records while checking against cyclical references.
 */
export async function mergePatients({ sourcePatientId, targetPatientId, hospitalId, actorId }) {
  if (sourcePatientId === targetPatientId) {
    throw new BadRequestError('Cannot merge patient into themselves');
  }

  return await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['merge:' + hospitalId.toLowerCase()]);
    // 1. Verify source and target belong to this hospital
    const checkRes = await client.query(
      `SELECT patient_id, merged_into FROM patient WHERE patient_id IN ($1, $2) AND hospital_id = $3`,
      [sourcePatientId, targetPatientId, hospitalId]
    );

    if (checkRes.rows.length < 2) {
      throw new NotFoundError('Both source and target patient records must exist in this hospital');
    }

    // 2. Cycle detection: ensure target is not already merged into source
    const chain = await client.query(
      `WITH RECURSIVE chain AS (
         SELECT patient_id, merged_into FROM patient WHERE patient_id = $1
         UNION
         SELECT p.patient_id, p.merged_into FROM patient p JOIN chain c ON p.patient_id = c.merged_into
       ) SELECT 1 FROM chain WHERE patient_id = $2`, [targetPatientId, sourcePatientId]);
    if (chain.rowCount) {
      throw new BadRequestError('Cyclic merge detected: target is already merged into source');
    }

    // 3. Mark source as merged
    await client.query(
      `UPDATE patient SET merged_into = $1 WHERE patient_id = $2`,
      [targetPatientId, sourcePatientId]
    );

    await writeAudit(client, {
      actorId,
      hospitalId,
      action: 'PATIENT_MERGE',
      entityType: 'PATIENT',
      entityId: sourcePatientId,
      after: { merged_into: targetPatientId },
    });

    return { merged: true, sourcePatientId, targetPatientId };
  });
}
