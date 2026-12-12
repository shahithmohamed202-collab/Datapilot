import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { HTTP_STATUS } from '../constants/httpStatus';
import { requireAuth } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';
import {
  approveRecommendation,
  dismissRecommendation,
  generateRecommendationsForDataset,
  listRecommendations,
} from '../services/pipeline.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

const recommendationsRouter = Router();
recommendationsRouter.use(requireAuth);

const idParamSchema = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid recommendation ID') });
const generateBodySchema = z.object({ datasetId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid dataset ID') });

recommendationsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const datasetId = typeof req.query.datasetId === 'string' && /^[a-f\d]{24}$/i.test(req.query.datasetId)
      ? req.query.datasetId
      : undefined;
    const recommendations = await listRecommendations(req.user!.sub, datasetId);
    return sendSuccess(res, { recommendations }, { message: 'Recommendations loaded' });
  }),
);

recommendationsRouter.post(
  '/generate',
  validateRequest({ body: generateBodySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { datasetId } = req.body as { datasetId: string };
    const recommendations = await generateRecommendationsForDataset(req.user!.sub, datasetId);
    return sendSuccess(res, { recommendations }, { message: 'Recommendations generated' });
  }),
);

recommendationsRouter.post(
  '/:id/approve',
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await approveRecommendation(req.user!.sub, req.params.id!);
    return sendSuccess(res, result, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Recommendation approved and applied',
    });
  }),
);

recommendationsRouter.post(
  '/:id/dismiss',
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const recommendation = await dismissRecommendation(req.user!.sub, req.params.id!);
    return sendSuccess(res, { recommendation }, { message: 'Recommendation dismissed' });
  }),
);

export { recommendationsRouter };
