import { Router, type Request, type Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { generateReportsPdf, getReportsOverview } from '../services/pipeline.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get(
  '/overview',
  asyncHandler(async (req: Request, res: Response) => {
    const report = await getReportsOverview(req.user!.sub);
    return sendSuccess(res, report, { message: 'Reports overview loaded' });
  }),
);

reportsRouter.get(
  '/summary.pdf',
  asyncHandler(async (req: Request, res: Response) => {
    const pdf = await generateReportsPdf(req.user!.sub);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="datapilot-summary.pdf"');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(pdf);
  }),
);

export { reportsRouter };
