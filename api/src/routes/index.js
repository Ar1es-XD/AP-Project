import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { patientRouter } from './patient.routes.js';
import { cityRouter } from './city.routes.js';

export const apiV1Router = Router();

apiV1Router.use('/auth', authRouter);
apiV1Router.use('/patients', patientRouter);
apiV1Router.use('/city', cityRouter);
