import { Router } from 'express';
import {
  getCityCapacityController,
  dispatchReferralController,
  listReferralsController,
  updateReferralStatusController,
} from '../controllers/city.controller.js';
import { authGuard, requireRole } from '../middleware/auth.js';
import { idempotencyGuard } from '../middleware/idempotency.js';

export const cityRouter = Router();

// Require authentication for all regional / city coordination endpoints
cityRouter.use(authGuard);

// 1. Regional capacity overview (Zero PHI, aggregated view)
cityRouter.get(
  '/capacity',
  requireRole('CITY_VIEWER', 'HOSPITAL_ADMIN', 'BED_MANAGER', 'DOCTOR', 'NURSE'),
  getCityCapacityController
);

// 2. Dispatch inter-hospital patient transfer (Protected by Idempotency-Key)
cityRouter.post(
  '/referrals',
  requireRole('BED_MANAGER', 'DOCTOR', 'HOSPITAL_ADMIN'),
  idempotencyGuard(),
  dispatchReferralController
);

// 3. List active & historical referrals
cityRouter.get(
  '/referrals',
  requireRole('BED_MANAGER', 'DOCTOR', 'HOSPITAL_ADMIN', 'CITY_VIEWER'),
  listReferralsController
);

// 4. Update referral status (Accept / Reject / Cancel)
cityRouter.patch(
  '/referrals/:id/status',
  requireRole('BED_MANAGER', 'HOSPITAL_ADMIN'),
  updateReferralStatusController
);
