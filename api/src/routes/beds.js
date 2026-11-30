import { Router } from 'express';
import { pool, withTransaction } from '../lib/db.js';
import { writeAudit } from '../lib/audit.js';
import { authGuard, requireRole } from '../middleware/auth.js';
import { canTransition } from '../lib/bedStateMachine.js';

const router = Router();

router.use(authGuard);

router.get('/', requireRole('BED_MANAGER', 'NURSE', 'HOSPITAL_ADMIN', 'FRONT_DESK'), async (req, res, next) => {
  try {
    const hospitalId = req.user.hospitalId;
    const { status, wardId } = req.query;

    let sql = `
      SELECT b.bed_id, b.bed_number, b.status, b.reserved_until, b.row_version,
             w.ward_id, w.name AS ward_name, w.floor, w.ward_type,
             a.admission_id, a.admitted_at, a.notes AS admission_notes,
             p.patient_id, p.full_name AS patient_name, p.uhid AS patient_uhid
      FROM bed b
      JOIN ward w ON w.ward_id = b.ward_id
      LEFT JOIN bed_assignment ba ON ba.bed_id = b.bed_id AND ba.released_at IS NULL
      LEFT JOIN admission a ON a.admission_id = ba.admission_id AND a.status = 'ACTIVE'
      LEFT JOIN patient p ON p.patient_id = a.patient_id
      WHERE b.hospital_id = $1
    `;
    const params = [hospitalId];
    let idx = 2;

    if (status) {
      sql += ` AND b.status = $${idx++}`;
      params.push(status);
    }
    if (wardId) {
      sql += ` AND b.ward_id = $${idx++}`;
      params.push(wardId);
    }

    sql += ' ORDER BY w.name, b.bed_number';

    const { rows } = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/:bedId/admit', requireRole('BED_MANAGER', 'NURSE', 'FRONT_DESK'), async (req, res, next) => {
  try {
    const { bedId } = req.params;
    const { patientId, notes } = req.body;
    const { userId, hospitalId } = req.user;

    if (!patientId) {
      return res.status(400).json({ error: { code: 'Bad_Request', message: 'patientId is required' } });
    }

    const result = await withTransaction(async (client) => {
      const patientRes = await client.query(
        `SELECT patient_id, merged_into
         FROM patient
         WHERE patient_id = $1 AND hospital_id = $2`,
        [patientId, hospitalId]
      );

      if (patientRes.rowCount === 0) {
        const err = new Error('Patient not found in this hospital');
        err.status = 404;
        throw err;
      }
      if (patientRes.rows[0].merged_into) {
        const err = new Error('Cannot admit a merged duplicate patient record');
        err.status = 409;
        throw err;
      }

      const activeAdm = await client.query(
        `SELECT 1 FROM admission WHERE patient_id = $1 AND status = 'ACTIVE'`,
        [patientId]
      );
      if (activeAdm.rowCount > 0) {
        const err = new Error('Patient already has an active inpatient admission');
        err.status = 409;
        throw err;
      }

      const bedRes = await client.query(
        `SELECT bed_id, status, row_version
         FROM bed
         WHERE bed_id = $1 AND hospital_id = $2
         FOR UPDATE SKIP LOCKED`,
        [bedId, hospitalId]
      );

      if (bedRes.rowCount === 0) {
        const err = new Error('Bed not available or already locked by another request');
        err.status = 409;
        throw err;
      }

      const bed = bedRes.rows[0];
      if (!canTransition(bed.status, 'OCCUPIED')) {
        const err = new Error(`Bed is currently ${bed.status}`);
        err.status = 409;
        throw err;
      }

      const admRes = await client.query(
        `INSERT INTO admission (hospital_id, patient_id, admitted_by, notes)
         VALUES ($1, $2, $3, $4)
         RETURNING admission_id`,
        [hospitalId, patientId, userId, notes || null]
      );
      const admissionId = admRes.rows[0].admission_id;

      await client.query(
        `INSERT INTO bed_assignment (bed_id, admission_id, hospital_id, assigned_by)
         VALUES ($1, $2, $3, $4)`,
        [bedId, admissionId, hospitalId, userId]
      );

      const updateRes = await client.query(
        `UPDATE bed
         SET status = 'OCCUPIED', row_version = row_version + 1, updated_at = now()
         WHERE bed_id = $1 AND row_version = $2`,
        [bedId, bed.row_version]
      );

      if (updateRes.rowCount === 0) {
        const err = new Error('Bed was modified by another request');
        err.status = 409;
        throw err;
      }

      await client.query(
        `UPDATE waitlist
         SET status = 'ASSIGNED',
             assigned_at = now(),
             assigned_bed_id = $1
         WHERE patient_id = $2
           AND hospital_id = $3
           AND status = 'WAITING'`,
        [bedId, patientId, hospitalId]
      );

      await writeAudit(client, {
        actorId: userId,
        hospitalId,
        action: 'ADMIT',
        entityType: 'admission',
        entityId: admissionId,
        after: { bedId, patientId },
      });

      return { admissionId, bedId };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:bedId/discharge', requireRole('BED_MANAGER', 'NURSE', 'FRONT_DESK'), async (req, res, next) => {
  try {
    const { bedId } = req.params;
    const { userId, hospitalId } = req.user;

    await withTransaction(async (client) => {
      const bedRes = await client.query(
        `SELECT bed_id, status, row_version
         FROM bed
         WHERE bed_id = $1 AND hospital_id = $2
         FOR UPDATE SKIP LOCKED`,
        [bedId, hospitalId]
      );

      if (bedRes.rowCount === 0) {
        const err = new Error('Bed not found or locked');
        err.status = 409;
        throw err;
      }

      const bed = bedRes.rows[0];
      if (!canTransition(bed.status, 'CLEANING')) {
        const err = new Error('Bed is not occupied');
        err.status = 409;
        throw err;
      }

      const assignRes = await client.query(
        `UPDATE bed_assignment
         SET released_at = now(), released_by = $1
         WHERE bed_id = $2 AND released_at IS NULL
         RETURNING admission_id`,
        [userId, bedId]
      );

      if (assignRes.rowCount === 0) {
        const err = new Error('No active assignment found for this bed');
        err.status = 409;
        throw err;
      }

      const admissionId = assignRes.rows[0].admission_id;

      await client.query(
        `UPDATE admission
         SET status = 'DISCHARGED',
             discharged_at = now(),
             discharged_by = $1,
             updated_at = now()
         WHERE admission_id = $2`,
        [userId, admissionId]
      );

      await client.query(
        `UPDATE bed
         SET status = 'CLEANING', row_version = row_version + 1, updated_at = now()
         WHERE bed_id = $1`,
        [bedId]
      );

      await client.query(
        `INSERT INTO housekeeping_task (hospital_id, bed_id, status)
         VALUES ($1, $2, 'PENDING')`,
        [hospitalId, bedId]
      );

      await writeAudit(client, {
        actorId: userId,
        hospitalId,
        action: 'DISCHARGE',
        entityType: 'admission',
        entityId: admissionId,
      });
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:bedId/transfer', requireRole('BED_MANAGER', 'NURSE'), async (req, res, next) => {
  try {
    const { bedId } = req.params;
    const { newBedId, notes } = req.body;
    const { userId, hospitalId } = req.user;

    if (!newBedId) {
      return res.status(400).json({ error: { code: 'Bad_Request', message: 'newBedId is required' } });
    }

    await withTransaction(async (client) => {
      const bedsRes = await client.query(
        `SELECT bed_id, bed_number, status, row_version
         FROM bed
         WHERE bed_id IN ($1, $2) AND hospital_id = $3
         FOR UPDATE SKIP LOCKED`,
        [bedId, newBedId, hospitalId]
      );

      if (bedsRes.rowCount !== 2) {
        const err = new Error('One or both beds are unavailable or locked');
        err.status = 409;
        throw err;
      }

      const fromBed = bedsRes.rows.find(b => b.bed_id === bedId);
      const toBed   = bedsRes.rows.find(b => b.bed_id === newBedId);

      if (!canTransition(fromBed.status, 'CLEANING')) {
        const err = new Error('Source bed is not occupied');
        err.status = 409;
        throw err;
      }
      if (!canTransition(toBed.status, 'OCCUPIED')) {
        const err = new Error('Target bed is not free');
        err.status = 409;
        throw err;
      }

      const oldAssign = await client.query(
        `UPDATE bed_assignment
         SET released_at = now(), released_by = $1
         WHERE bed_id = $2 AND released_at IS NULL
         RETURNING admission_id`,
        [userId, bedId]
      );

      if (oldAssign.rowCount === 0) {
        const err = new Error('No active assignment on source bed');
        err.status = 409;
        throw err;
      }

      const admissionId = oldAssign.rows[0].admission_id;

      await client.query(
        `INSERT INTO bed_assignment (bed_id, admission_id, hospital_id, assigned_by, notes)
         VALUES ($1, $2, $3, $4, $5)`,
        [newBedId, admissionId, hospitalId, userId, notes || null]
      );

      await client.query(
        `UPDATE bed SET status = 'CLEANING', row_version = row_version + 1, updated_at = now()
         WHERE bed_id = $1`,
        [bedId]
      );
      await client.query(
        `UPDATE bed SET status = 'OCCUPIED', row_version = row_version + 1, updated_at = now()
         WHERE bed_id = $1`,
        [newBedId]
      );

      await client.query(
        `INSERT INTO housekeeping_task (hospital_id, bed_id, status, notes)
         VALUES ($1, $2, 'PENDING', $3)`,
        [hospitalId, bedId, `Released after patient transfer to ${toBed.bed_number || newBedId}`]
      );

      await writeAudit(client, {
        actorId: userId,
        hospitalId,
        action: 'TRANSFER',
        entityType: 'admission',
        entityId: admissionId,
        after: { fromBedId: bedId, toBedId: newBedId },
      });
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
