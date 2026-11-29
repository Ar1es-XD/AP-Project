import { Router } from 'express';
import {
  registerPatientController,
  searchPatientsController,
  getPatientByIdController,
  mergePatientsController,
} from '../controllers/patient.controller.js';
import { authGuard, requireRole } from '../middleware/auth.js';

export const patientRouter = Router();

// Protect all patient routes with authentication
patientRouter.use(authGuard);

// 1. Search patients with duplicate detection
patientRouter.get(
  '/search',
  requireRole('FRONT_DESK', 'NURSE', 'DOCTOR', 'BED_MANAGER', 'HOSPITAL_ADMIN', 'CITY_VIEWER'),
  searchPatientsController
);

// 2. Register new patient (issues unique UHID)
patientRouter.post(
  '/',
  requireRole('FRONT_DESK', 'HOSPITAL_ADMIN'),
  registerPatientController
);

// 3. Get single patient by ID
patientRouter.get(
  '/:id',
  requireRole('FRONT_DESK', 'NURSE', 'DOCTOR', 'BED_MANAGER', 'HOSPITAL_ADMIN', 'CITY_VIEWER'),
  getPatientByIdController
);

// 4. Merge duplicate patient records (Admin only)
patientRouter.post(
  '/merge',
  requireRole('HOSPITAL_ADMIN'),
  mergePatientsController
);
