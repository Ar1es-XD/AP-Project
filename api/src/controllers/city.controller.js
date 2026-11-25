import { z } from 'zod';
import {
  getCityCapacityOverview,
  dispatchReferral,
  listReferrals,
  updateReferralStatus,
} from '../services/city.service.js';

const dispatchReferralSchema = z.object({
  destinationHospitalId: z.string().uuid('Invalid destination hospital UUID'),
  patientId: z.string().uuid('Invalid patient UUID'),
  reason: z.string().trim().min(3, 'Referral reason must be at least 3 characters'),
  priority: z.enum(['ROUTINE', 'URGENT', 'EMERGENCY']).optional().default('ROUTINE'),
  expiresHours: z.coerce.number().int().min(1).max(72).optional().default(24),
  notes: z.string().optional(),
});

const updateReferralSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED']),
  notes: z.string().optional(),
});

export async function getCityCapacityController(req, res, next) {
  try {
    const cityId = req.query.cityId || null;
    const hospitalId = req.query.hospitalId || null;

    const data = await getCityCapacityOverview({ cityId, hospitalId });
    res.status(200).json({
      status: 'success',
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function dispatchReferralController(req, res, next) {
  try {
    const validated = dispatchReferralSchema.parse(req.body);
    const originHospitalId = req.user?.hospitalId;

    if (!originHospitalId) {
      return res.status(400).json({
        error: {
          code: 'Bad_Request',
          message: 'Origin hospital ID is required in authenticated user context',
        },
      });
    }

    const referral = await dispatchReferral({
      originHospitalId,
      destinationHospitalId: validated.destinationHospitalId,
      patientId: validated.patientId,
      reason: validated.reason,
      priority: validated.priority,
      expiresHours: validated.expiresHours,
      notes: validated.notes,
      actorId: req.user?.userId || null,
      requestId: req.id || null,
    });

    res.status(201).json({
      status: 'success',
      data: referral,
    });
  } catch (err) {
    next(err);
  }
}

export async function listReferralsController(req, res, next) {
  try {
    const isCityViewer = req.user?.roles?.includes('CITY_VIEWER');
    const hospitalId = isCityViewer ? req.query.hospitalId || null : req.user?.hospitalId;
    const status = req.query.status || null;
    const direction = req.query.direction || 'all';
    const limit = Number.parseInt(req.query.limit, 10) || 50;
    const offset = Number.parseInt(req.query.offset, 10) || 0;

    const result = await listReferrals({
      hospitalId,
      status,
      direction,
      limit,
      offset,
    });

    res.status(200).json({
      status: 'success',
      data: result.referrals,
      pagination: {
        total: result.total,
        limit,
        offset,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateReferralStatusController(req, res, next) {
  try {
    const { id } = req.params;
    const validated = updateReferralSchema.parse(req.body);
    const hospitalId = req.user?.hospitalId || null;

    const updated = await updateReferralStatus({
      referralId: id,
      hospitalId,
      status: validated.status,
      actorId: req.user?.userId || null,
      notes: validated.notes || null,
      requestId: req.id || null,
    });

    res.status(200).json({
      status: 'success',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
