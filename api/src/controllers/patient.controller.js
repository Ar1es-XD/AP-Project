import { ForbiddenError } from '../lib/errors.js';
import { z } from 'zod';
import {
  registerPatient,
  searchPatients,
  getPatientById,
  mergePatients,
} from '../services/patient.service.js';

const normalizedPhoneSchema = z.preprocess(
  (val) => {
    if (typeof val !== 'string') return val;
    const cleaned = val.trim().replace(/[\s\-().]/g, '');
    return cleaned === '' ? undefined : cleaned;
  },
  z
    .string()
    .regex(/^\+?[1-9]\d{1,14}$/, 'Enter a valid phone number (e.g. +91 98765 43210)')
    .optional()
);

const validPastDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be YYYY-MM-DD')
  .refine((val) => {
    const [y, m, d] = val.split('-').map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    const isRealDate =
      parsed.getUTCFullYear() === y &&
      parsed.getUTCMonth() === m - 1 &&
      parsed.getUTCDate() === d;
    if (!isRealDate) return false;
    return val <= new Date().toISOString().slice(0, 10);
  }, 'Date of birth must be a valid calendar date not in the future');

export const registerPatientSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  dateOfBirth: validPastDateSchema,
  sex: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  phoneE164: normalizedPhoneSchema,
  hospitalId: z.string().uuid().optional(),
  allowDuplicatePhone: z.boolean().optional().default(false),
});

const searchPatientsSchema = z.object({
  hospitalId: z.string().uuid().optional(),
  q: z.string().optional(),
  phone: z.string().optional(),
  uhid: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const mergeSchema = z.object({
  sourcePatientId: z.string().uuid(),
  targetPatientId: z.string().uuid(),
});

export async function registerPatientController(req, res, next) {
  try {
    const validated = registerPatientSchema.parse(req.body);
    const hospitalId = req.user?.hospitalId;
    if (validated.hospitalId && validated.hospitalId.toLowerCase() !== hospitalId) throw new ForbiddenError();

    if (!hospitalId) {
      return res.status(400).json({
        error: {
          code: 'Bad_Request',
          message: 'Hospital context is required to register a patient',
        },
      });
    }

    const patient = await registerPatient({
      hospitalId,
      fullName: validated.fullName,
      dateOfBirth: validated.dateOfBirth,
      sex: validated.sex,
      phoneE164: validated.phoneE164,
      actorId: req.user?.userId || null,
      requestId: req.auditId || null,
      allowDuplicatePhone: validated.allowDuplicatePhone,
    });

    res.status(201).json({
      status: 'success',
      data: patient,
    });
  } catch (err) {
    next(err);
  }
}

export async function searchPatientsController(req, res, next) {
  try {
    const queryParams = searchPatientsSchema.parse(req.query);
    const hospitalId = req.user?.hospitalId;
    if (queryParams.hospitalId && queryParams.hospitalId.toLowerCase() !== hospitalId) throw new ForbiddenError();

    if (!hospitalId) {
      return res.status(400).json({
        error: {
          code: 'Bad_Request',
          message: 'Hospital context is required to search patients',
        },
      });
    }

    const result = await searchPatients({
      hospitalId,
      searchTerm: queryParams.q || '',
      phone: queryParams.phone || '',
      uhid: queryParams.uhid || '',
      limit: queryParams.limit,
      offset: queryParams.offset,
    });

    res.status(200).json({
      status: 'success',
      data: result.patients,
      pagination: {
        total: result.total,
        limit: result.limit,
        offset: result.offset,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getPatientByIdController(req, res, next) {
  try {
    const { id } = req.params;
    const hospitalId = req.user?.hospitalId;
    const patient = await getPatientById(id, hospitalId);

    res.status(200).json({
      status: 'success',
      data: patient,
    });
  } catch (err) {
    next(err);
  }
}

export async function mergePatientsController(req, res, next) {
  try {
    const validated = mergeSchema.parse(req.body);
    const hospitalId = req.user?.hospitalId;

    const result = await mergePatients({
      sourcePatientId: validated.sourcePatientId,
      targetPatientId: validated.targetPatientId,
      hospitalId,
      actorId: req.user?.userId,
    });

    res.status(200).json({
      status: 'success',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
