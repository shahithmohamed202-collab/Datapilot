import { Router } from 'express';
import { authRouter } from './auth.routes';
import { datasetRouter } from './dataset.routes';
import { healthRouter } from './health.routes';
import { recommendationsRouter } from './recommendations.routes';
import { reportsRouter } from './reports.routes';
import { userRouter } from './user.routes';
import { workflowsRouter } from './workflows.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/datasets', datasetRouter);
apiRouter.use('/recommendations', recommendationsRouter);
apiRouter.use('/workflows', workflowsRouter);
apiRouter.use('/reports', reportsRouter);

export { apiRouter };
