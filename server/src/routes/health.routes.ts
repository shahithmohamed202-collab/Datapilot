import { Router } from 'express';
import { getHealth } from '../controllers/health.controller';
import { validateRequest } from '../middleware/validateRequest';
import { healthQuerySchema } from '../validators/health.validator';

const healthRouter = Router();

healthRouter.get('/', validateRequest({ query: healthQuerySchema }), getHealth);

export { healthRouter };
