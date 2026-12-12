import { Router } from 'express';
import {
  applyCleanDataset,
  compareDataset,
  deleteDataset,
  downloadDataset,
  getDataset,
  getDatasetExecutions,
  getDatasetProfile,
  getDatasetVersions,
  listDatasets,
  previewCleanDataset,
  renameDataset,
  rollbackDataset,
  runDatasetProfile,
  uploadDataset,
} from '../controllers/dataset.controller';
import { requireAuth } from '../middleware/auth';
import { datasetUploadMiddleware } from '../middleware/upload';
import { validateRequest } from '../middleware/validateRequest';
import {
  cleanDatasetBodySchema,
  compareVersionsQuerySchema,
  datasetIdParamSchema,
  downloadDatasetQuerySchema,
  listDatasetsQuerySchema,
  renameDatasetSchema,
  rollbackBodySchema,
  versionQuerySchema,
} from '../validators/dataset.validator';

const datasetRouter = Router();

datasetRouter.use(requireAuth);

datasetRouter.post('/', datasetUploadMiddleware.single('file'), uploadDataset);
datasetRouter.get('/', validateRequest({ query: listDatasetsQuerySchema }), listDatasets);
datasetRouter.get('/:id', validateRequest({ params: datasetIdParamSchema }), getDataset);
datasetRouter.patch(
  '/:id',
  validateRequest({ params: datasetIdParamSchema, body: renameDatasetSchema }),
  renameDataset,
);
datasetRouter.delete('/:id', validateRequest({ params: datasetIdParamSchema }), deleteDataset);

datasetRouter.post(
  '/:id/profile',
  validateRequest({ params: datasetIdParamSchema, query: versionQuerySchema }),
  runDatasetProfile,
);
datasetRouter.get(
  '/:id/profile',
  validateRequest({ params: datasetIdParamSchema, query: versionQuerySchema }),
  getDatasetProfile,
);
datasetRouter.post(
  '/:id/clean/preview',
  validateRequest({ params: datasetIdParamSchema, body: cleanDatasetBodySchema }),
  previewCleanDataset,
);
datasetRouter.post(
  '/:id/clean/apply',
  validateRequest({ params: datasetIdParamSchema, body: cleanDatasetBodySchema }),
  applyCleanDataset,
);
datasetRouter.get('/:id/versions', validateRequest({ params: datasetIdParamSchema }), getDatasetVersions);
datasetRouter.post(
  '/:id/rollback',
  validateRequest({ params: datasetIdParamSchema, body: rollbackBodySchema }),
  rollbackDataset,
);
datasetRouter.get(
  '/:id/compare',
  validateRequest({ params: datasetIdParamSchema, query: compareVersionsQuerySchema }),
  compareDataset,
);
datasetRouter.get(
  '/:id/download',
  validateRequest({ params: datasetIdParamSchema, query: downloadDatasetQuerySchema }),
  downloadDataset,
);
datasetRouter.get('/:id/executions', validateRequest({ params: datasetIdParamSchema }), getDatasetExecutions);

export { datasetRouter };
