import { Router } from 'express';
import { loginController, logoutController, getMeController } from '../controllers/auth.controller.js';
import { authGuard } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rate-limit.js';

export const authRouter = Router();

// Public login route protected by IP rate limiter
authRouter.post('/login', authLimiter, loginController);

// Authenticated session routes
authRouter.post('/logout', authGuard, logoutController);
authRouter.get('/me', authGuard, getMeController);
