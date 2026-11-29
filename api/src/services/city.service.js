import { query, withTransaction } from '../lib/db.js';
import { logAudit, writeAudit } from '../lib/audit.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../lib/errors.js';
import { emitDomainEvent, DOMAIN_EVENTS } from '../lib/events.js';

/**
 * Retrieves cross-hospital capacity metrics across a city or region.
 * Uses v_hospital_capacity view for aggregated data with zero PHI.
 */
export async function getCityCapacityOverview({ cityId = null, hospitalId = null } = {}) {
  const conditions = [];
  const params = [];
  let paramIdx = 1;

  if (cityId) {
    conditions.push(`city_id = $${paramIdx++}`);
    params.push(cityId);
  }

  if (hospitalId) {
    conditions.push(`hospital_id = $${paramIdx++}`);
    params.push(hospitalId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      hospital_id,
      hospital_name,
      hospital_type,
      city_id,
      city_name,
      total_beds,
      available_beds,
      occupied_beds,
      cleaning_beds,
      reserved_beds,
      icu_total_beds,
      icu_available_beds,
      icu_occupied_beds,
      bed_occupancy_rate,
      icu_occupancy_rate,
      active_queue_count,
      live_doctors_count,
      aggregated_at
    FROM v_hospital_capacity
    ${whereClause}
    ORDER BY hospital_name ASC
  `;

  const res = await query(sql, params);

  // Compute regional summary rollups
  const hospitals = res.rows;
  const regionalSummary = hospitals.reduce(
    (acc, h) => {
      acc.total_hospitals += 1;
      acc.total_beds += Number(h.total_beds || 0);
      acc.available_beds += Number(h.available_beds || 0);
      acc.occupied_beds += Number(h.occupied_beds || 0);
      acc.icu_total_beds += Number(h.icu_total_beds || 0);
      acc.icu_occupied_beds += Number(h.icu_occupied_beds || 0);
      acc.icu_available_beds += Number(h.icu_available_beds || 0);
      acc.active_queue_count += Number(h.active_queue_count || 0);
      acc.live_doctors_count += Number(h.live_doctors_count || 0);
      return acc;
    },
    {
      total_hospitals: 0,
      total_beds: 0,
      available_beds: 0,
      occupied_beds: 0,
      icu_total_beds: 0,
      icu_occupied_beds: 0,
      icu_available_beds: 0,
      active_queue_count: 0,
      live_doctors_count: 0,
    }
  );

  regionalSummary.regional_bed_occupancy_rate =
    regionalSummary.total_beds > 0
      ? Number((regionalSummary.occupied_beds / regionalSummary.total_beds).toFixed(4))
      : 0;

  regionalSummary.regional_icu_occupancy_rate =
    regionalSummary.icu_total_beds > 0
      ? Number((regionalSummary.icu_occupied_beds / regionalSummary.icu_total_beds).toFixed(4))
      : 0;

  return {
    summary: regionalSummary,
    facilities: hospitals,
  };
}

/**
 * Dispatches an inter-hospital patient referral with an expiration deadline.
 */
export async function dispatchReferral({
  originHospitalId,
  destinationHospitalId,
  patientId,
  reason,
  priority = 'ROUTINE',
  expiresHours = 24,
  notes = null,
  actorId = null,
  requestId = null,
}, transactionClient = null) {
  if (!originHospitalId || !destinationHospitalId || !patientId || !reason) {
    throw new BadRequestError('originHospitalId, destinationHospitalId, patientId, and reason are required');
  }

  if (originHospitalId === destinationHospitalId) {
    throw new BadRequestError('Referral destination must be a different hospital facility');
  }

  const run = async client => {
    // 1. Verify patient exists and belongs to origin hospital
    const patientCheck = await client.query(
      `SELECT patient_id, full_name, uhid FROM patient WHERE patient_id = $1 AND hospital_id = $2`,
      [patientId, originHospitalId]
    );

    if (patientCheck.rows.length === 0) {
      throw new NotFoundError('Patient not found in origin hospital');
    }

    // 2. Verify destination hospital exists
    const destCheck = await client.query(`SELECT hospital_id, name FROM hospital WHERE hospital_id = $1`, [
      destinationHospitalId,
    ]);

    if (destCheck.rows.length === 0) {
      throw new NotFoundError('Destination hospital does not exist');
    }

    const expiresInterval = `${Number.parseInt(expiresHours, 10) || 24} hours`;

    const insertSql = `
      INSERT INTO referral (
        origin_hospital_id,
        destination_hospital_id,
        patient_id,
        reason,
        priority,
        status,
        requested_by,
        notes,
        expires_at
      ) VALUES ($1, $2, $3, $4, $5, 'PENDING', $6, $7, NOW() + INTERVAL '${expiresInterval}')
      RETURNING
        referral_id,
        origin_hospital_id,
        destination_hospital_id,
        patient_id,
        reason,
        priority,
        status,
        requested_by,
        notes,
        created_at,
        expires_at
    `;

    const res = await client.query(insertSql, [
      originHospitalId,
      destinationHospitalId,
      patientId,
      reason.trim(),
      priority,
      actorId,
      notes,
    ]);

    const referral = res.rows[0];

    await writeAudit(client, {
      actorId,
      hospitalId: originHospitalId,
      action: 'REFERRAL_DISPATCH',
      entityType: 'REFERRAL',
      entityId: referral.referral_id,
      after: {
        destination_hospital_id: destinationHospitalId,
        patient_id: patientId,
        priority,
        expires_at: referral.expires_at,
      },
      requestId,
    });

    return referral;
  };
  if (transactionClient) return run(transactionClient);
  const referral = await withTransaction(run);
  notifyReferralDispatched(referral);
  return referral;
}

export function notifyReferralDispatched(referral) {
  emitDomainEvent(DOMAIN_EVENTS.REFERRAL_DISPATCHED, {
    referralId: referral.referral_id,
    originHospitalId: referral.origin_hospital_id,
    destinationHospitalId: referral.destination_hospital_id,
    patientId: referral.patient_id,
  });
}

/**
 * List active and historical referrals.
 */
export async function listReferrals({
  hospitalId = null,
  status = null,
  direction = 'all',
  limit = 50,
  offset = 0,
} = {}) {
  const conditions = [];
  const params = [];
  let paramIdx = 1;

  if (hospitalId) {
    if (direction === 'incoming') {
      conditions.push(`r.destination_hospital_id = $${paramIdx++}`);
      params.push(hospitalId);
    } else if (direction === 'outgoing') {
      conditions.push(`r.origin_hospital_id = $${paramIdx++}`);
      params.push(hospitalId);
    } else {
      conditions.push(`(r.origin_hospital_id = $${paramIdx} OR r.destination_hospital_id = $${paramIdx})`);
      params.push(hospitalId);
      paramIdx++;
    }
  }

  if (status) {
    conditions.push(`r.status = $${paramIdx++}`);
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limitParam = `$${paramIdx++}`;
  const offsetParam = `$${paramIdx++}`;
  params.push(limit, offset);

  const sql = `
    WITH matches AS (SELECT
      r.referral_id,
      r.origin_hospital_id,
      oh.name AS origin_hospital_name,
      r.destination_hospital_id,
      dh.name AS destination_hospital_name,
      r.patient_id,
      p.uhid AS patient_uhid,
      p.full_name AS patient_name,
      r.reason,
      r.priority,
      r.status,
      r.notes,
      r.created_at,
      r.expires_at,
      r.updated_at
    FROM referral r
    JOIN hospital oh ON oh.hospital_id = r.origin_hospital_id
    JOIN hospital dh ON dh.hospital_id = r.destination_hospital_id
    JOIN patient p ON p.patient_id = r.patient_id
    ${whereClause}
    ), page AS (
      SELECT * FROM matches ORDER BY created_at DESC, referral_id
      LIMIT ${limitParam} OFFSET ${offsetParam}
    )
    SELECT page.*, counts.total_count
    FROM (SELECT count(*) AS total_count FROM matches) counts LEFT JOIN page ON true
    ORDER BY page.created_at DESC, page.referral_id
  `;

  const res = await query(sql, params);
  const total = res.rows.length > 0 ? Number.parseInt(res.rows[0].total_count, 10) : 0;

  const referrals = res.rows.filter(row => row.referral_id).map((row) => {
    const { total_count, ...data } = row;
    return data;
  });

  return {
    total,
    referrals,
  };
}

/**
 * Updates referral state (ACCEPT, REJECT, CANCEL).
 */
export async function updateReferralStatus({
  referralId,
  hospitalId,
  status,
  actorId = null,
  notes = null,
  requestId = null,
}) {
  const allowedStatuses = ['ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED'];
  if (!allowedStatuses.includes(status)) {
    throw new BadRequestError(`Invalid status. Allowed values: ${allowedStatuses.join(', ')}`);
  }

  return await withTransaction(async (client) => {
    const checkRes = await client.query(
      `SELECT referral_id, origin_hospital_id, destination_hospital_id, status, expires_at
       FROM referral
       WHERE referral_id = $1 FOR UPDATE`,
      [referralId]
    );

    const referral = checkRes.rows[0];
    if (!referral) {
      throw new NotFoundError('Referral record not found');
    }

    if (referral.status !== (status === 'COMPLETED' ? 'ACCEPTED' : 'PENDING')) {
      throw new BadRequestError(`Cannot update referral in '${referral.status}' state`);
    }

    if (!hospitalId || ![referral.origin_hospital_id, referral.destination_hospital_id].includes(hospitalId)) {
      throw new ForbiddenError('A participating hospital is required');
    }
    // Role-based action checks
    if (status === 'ACCEPTED' || status === 'REJECTED') {
      if (hospitalId && referral.destination_hospital_id !== hospitalId) {
        throw new ForbiddenError('Only the destination hospital facility can accept or reject a referral');
      }
    } else if (status === 'CANCELLED') {
      if (hospitalId && referral.origin_hospital_id !== hospitalId) {
        throw new ForbiddenError('Only the origin hospital facility can cancel a referral');
      }
    }

    const updateRes = await client.query(
      `UPDATE referral
       SET status = $1,
           reviewed_by = $2,
           notes = COALESCE($3, notes),
           updated_at = NOW()
       WHERE referral_id = $4 AND ($1 <> 'ACCEPTED' OR expires_at > clock_timestamp())
       RETURNING *`,
      [status, actorId, notes, referralId]
    );

    if (!updateRes.rowCount) throw new BadRequestError('Referral has expired');
    const updated = updateRes.rows[0];

    await writeAudit(client, {
      actorId,
      hospitalId: hospitalId || referral.origin_hospital_id,
      action: `REFERRAL_${status}`,
      entityType: 'REFERRAL',
      entityId: referralId,
      before: { status: referral.status },
      after: { status, notes },
      requestId,
    });

    emitDomainEvent(DOMAIN_EVENTS.REFERRAL_STATUS_CHANGED, {
      referralId,
      oldStatus: referral.status,
      newStatus: status,
    });

    return updated;
  });
}
