import { z } from 'zod';
import { authenticateUser, getUserById, logoutUser } from '../services/auth.service.js';
import { emitDomainEvent, DOMAIN_EVENTS } from '../lib/events.js';

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export async function loginController(req, res, next) {
  try {
    const validated = loginSchema.parse(req.body);
    const ipAddress = req.ip || req.socket?.remoteAddress;

    const result = await authenticateUser({
      email: validated.email,
      password: validated.password,
      ipAddress,
    });

    emitDomainEvent(DOMAIN_EVENTS.AUTH_LOGIN_SUCCESS, {
      userId: result.user.userId,
      email: result.user.email,
      hospitalId: result.user.hospitalId,
    });

    res.status(200).json(result);
  } catch (err) {
    if (err.code === 'Account_Locked') {
      emitDomainEvent(DOMAIN_EVENTS.AUTH_LOCKOUT, {
        email: req.body?.email,
        lockedUntil: err.locked_until,
      });
    } else {
      emitDomainEvent(DOMAIN_EVENTS.AUTH_LOGIN_FAILED, {
        email: req.body?.email,
      });
    }
    next(err);
  }
}

export async function logoutController(req, res, next) {
  try {
    const userId = req.user?.userId;
    const hospitalId = req.user?.hospitalId;
    const ipAddress = req.ip || req.socket?.remoteAddress;

    if (userId) {
      await logoutUser({ userId, hospitalId, ipAddress });
      emitDomainEvent(DOMAIN_EVENTS.AUTH_LOGOUT, { userId, hospitalId });
    }

    res.status(200).json({
      status: 'success',
      message: 'Logged out successfully',
    });
  } catch (err) {
    next(err);
  }
}

export async function getMeController(req, res, next) {
  try {
    const userId = req.user?.userId;
    const userProfile = await getUserById(userId);
    res.status(200).json({ user: userProfile });
  } catch (err) {
    next(err);
  }
}
