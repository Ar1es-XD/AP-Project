import { Router } from 'express';
import { pool } from '../lib/db.js';
import { authGuard, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authGuard);

// GET /waitlist
router.get('/', requireRole('BED_MANAGER', 'NURSE', 'FRONT_DESK', 'HOSPITAL_ADMIN'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT w.waitlist_id, w.priority, w.status, w.requested_at, w.notes,
              p.patient_id, p.full_name, p.uhid
       FROM waitlist w
       JOIN patient p ON p.patient_id = w.patient_id
       WHERE w.hospital_id = $1 AND w.status = 'WAITING'
       ORDER BY w.priority DESC, w.requested_at ASC`,
      [req.user.hospitalId]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /waitlist
router.post('/', requireRole('BED_MANAGER', 'NURSE', 'FRONT_DESK'), async (req, res, next) => {
  try {
    const { patientId, preferredWardId, priority = 0, notes } = req.body;
    const { userId, hospitalId } = req.user;

    if (!patientId) {
      return res.status(400).json({ error: { code: 'Bad_Request', message: 'patientId is required' } });
    }

    // Verify patient belongs to the authenticated user's hospital tenant
    const patientRes = await pool.query(
      `SELECT patient_id, hospital_id FROM patient WHERE patient_id = $1`,
      [patientId]
    );

    if (patientRes.rowCount === 0) {
      return res.status(404).json({ error: { code: 'Not_Found', message: 'Patient not found' } });
    }

    if (patientRes.rows[0].hospital_id !== hospitalId) {
      return res.status(403).json({
        error: { code: 'Cross_Hospital_Forbidden', message: 'Patient belongs to another hospital tenant' },
      });
    }

    const activeAdmission = await pool.query(
      `SELECT 1 FROM admission WHERE patient_id = $1 AND status = 'ACTIVE'`,
      [patientId]
    );
    if (activeAdmission.rowCount > 0) {
      return res.status(409).json({
        error: { code: 'Conflict', message: 'Patient already has an active inpatient admission' },
      });
    }

    const existingWaitlist = await pool.query(
      `SELECT 1 FROM waitlist WHERE hospital_id = $1 AND patient_id = $2 AND status = 'WAITING'`,
      [hospitalId, patientId]
    );
    if (existingWaitlist.rowCount > 0) {
      return res.status(409).json({
        error: { code: 'Conflict', message: 'Patient is already waiting in the admission waitlist' },
      });
    }

    // Verify preferred ward belongs to user's hospital if provided
    if (preferredWardId) {
      const wardRes = await pool.query(
        `SELECT ward_id FROM ward WHERE ward_id = $1 AND hospital_id = $2`,
        [preferredWardId, hospitalId]
      );
      if (wardRes.rowCount === 0) {
        return res.status(400).json({ error: { code: 'Bad_Request', message: 'Invalid preferredWardId for this hospital' } });
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO waitlist
         (hospital_id, patient_id, preferred_ward_id, priority, requested_by, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [hospitalId, patientId, preferredWardId || null, priority, userId, notes || null]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

export default router;
