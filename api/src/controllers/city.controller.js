import { z } from 'zod';
import {
  getCityCapacityOverview,
  dispatchReferral,
  notifyReferralDispatched,
  listReferrals,
  updateReferralStatus,
} from '../services/city.service.js';

const pageInteger = (min, max) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));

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
    const cityId = z.string().uuid().optional().parse(req.query.cityId);
    const hospitalId = z.string().uuid().optional().parse(req.query.hospitalId);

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

    const { replay, status, body } = await req.runIdempotently(async client => {
      const referral = await dispatchReferral({
        ...validated, originHospitalId, actorId: req.user.userId, requestId: req.auditId,
      }, client);
      return { status: 201, body: { status: 'success', data: referral } };
    });
    if (replay) res.setHeader('X-Cache', 'HIT');
    else notifyReferralDispatched(body.data);
    res.status(status).json(body);
  } catch (err) {
    next(err);
  }
}

export async function listReferralsController(req, res, next) {
  try {
    const hospitalId = z.string().uuid().parse(req.user?.hospitalId);
    const status = req.query.status || null;
    const direction = req.query.direction || 'all';
    const limit = pageInteger(1, 100).default(50).parse(req.query.limit);
    const offset = pageInteger(0, Number.MAX_SAFE_INTEGER).default(0).parse(req.query.offset);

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
    const id = z.string().uuid().parse(req.params.id);
    const validated = updateReferralSchema.parse(req.body);
    const hospitalId = req.user?.hospitalId || null;

    const updated = await updateReferralStatus({
      referralId: id,
      hospitalId,
      status: validated.status,
      actorId: req.user?.userId || null,
      notes: validated.notes || null,
      requestId: req.auditId || null,
    });

    res.status(200).json({
      status: 'success',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
