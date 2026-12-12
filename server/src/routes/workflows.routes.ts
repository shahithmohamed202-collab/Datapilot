import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { HTTP_STATUS } from '../constants/httpStatus';
import { requireAuth } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';
import {
  createWorkflow,
  deleteWorkflow,
  listExecutionLogs,
  listWorkflows,
  runWorkflow,
  updateWorkflow,
} from '../services/pipeline.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

const workflowsRouter = Router();
workflowsRouter.use(requireAuth);

const idParamSchema = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid workflow ID') });
const workflowBodySchema = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(500).optional(),
  nodes: z
    .array(
      z.object({
        id: z.string().min(1),
        type: z.string().min(1),
        position: z.object({ x: z.number(), y: z.number() }).optional(),
        config: z.record(z.unknown()).optional(),
      }),
    )
    .min(1),
  edges: z.array(z.object({ id: z.string().optional(), source: z.string(), target: z.string() })),
});

const runBodySchema = z.object({
  datasetId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid dataset ID'),
});

workflowsRouter.get(
  '/executions',
  asyncHandler(async (req: Request, res: Response) => {
    const executions = await listExecutionLogs(req.user!.sub);
    return sendSuccess(res, { executions }, { message: 'Execution history loaded' });
  }),
);

workflowsRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const workflows = await listWorkflows(req.user!.sub);
    return sendSuccess(res, { workflows }, { message: 'Workflows loaded' });
  }),
);

workflowsRouter.post(
  '/',
  validateRequest({ body: workflowBodySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof workflowBodySchema>;
    const workflow = await createWorkflow(req.user!.sub, body);
    return sendSuccess(res, { workflow }, { statusCode: HTTP_STATUS.CREATED, message: 'Workflow saved' });
  }),
);

workflowsRouter.patch(
  '/:id',
  validateRequest({ params: idParamSchema, body: workflowBodySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof workflowBodySchema>;
    const workflow = await updateWorkflow(req.user!.sub, req.params.id!, body);
    return sendSuccess(res, { workflow }, { message: 'Workflow updated' });
  }),
);

workflowsRouter.delete(
  '/:id',
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    await deleteWorkflow(req.user!.sub, req.params.id!);
    return sendSuccess(res, null, { message: 'Workflow deleted' });
  }),
);

workflowsRouter.post(
  '/:id/run',
  validateRequest({ params: idParamSchema, body: runBodySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { datasetId } = req.body as { datasetId: string };
    const result = await runWorkflow(req.user!.sub, req.params.id!, datasetId);
    return sendSuccess(res, result, { statusCode: HTTP_STATUS.CREATED, message: 'Workflow executed successfully' });
  }),
);

export { workflowsRouter };
