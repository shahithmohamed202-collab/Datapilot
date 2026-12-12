import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import {
  deleteOwnedDataset,
  getOwnedDatasetById,
  listUserDatasets,
  renameOwnedDataset,
  uploadAndProcessDataset,
} from '../services/dataset.service';
import {
  applyDatasetCleaning,
  compareDatasetVersions,
  exportDatasetFile,
  getLatestProfile,
  listDatasetVersions,
  listExecutionLogs,
  previewDatasetCleaning,
  profileDataset,
  rollbackDatasetVersion,
} from '../services/pipeline.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CleanDatasetInput,
  ListDatasetsQuery,
  RenameDatasetInput,
} from '../validators/dataset.validator';

export const uploadDataset = asyncHandler(async (req: Request, res: Response) => {
  const displayName =
    typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;
  const dataset = await uploadAndProcessDataset(req.user!.sub, req.file, displayName);

  return sendSuccess(
    res,
    { dataset },
    {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Dataset uploaded and analyzed successfully',
    },
  );
});

export const listDatasets = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListDatasetsQuery;
  const result = await listUserDatasets(req.user!.sub, query);

  return sendSuccess(
    res,
    { datasets: result.datasets },
    {
      meta: { pagination: result.pagination },
      message: 'Datasets fetched successfully',
    },
  );
});

export const getDataset = asyncHandler(async (req: Request, res: Response) => {
  const dataset = await getOwnedDatasetById(req.user!.sub, req.params.id!);
  return sendSuccess(res, { dataset }, { message: 'Dataset loaded' });
});

export const renameDataset = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as RenameDatasetInput;
  const dataset = await renameOwnedDataset(req.user!.sub, req.params.id!, input);

  return sendSuccess(res, { dataset }, { message: 'Dataset renamed successfully' });
});

export const deleteDataset = asyncHandler(async (req: Request, res: Response) => {
  await deleteOwnedDataset(req.user!.sub, req.params.id!);

  return sendSuccess(res, null, {
    statusCode: HTTP_STATUS.OK,
    message: 'Dataset deleted successfully',
  });
});

export const runDatasetProfile = asyncHandler(async (req: Request, res: Response) => {
  const version = req.query.version ? Number(req.query.version) : undefined;
  const result = await profileDataset(req.user!.sub, req.params.id!, version);
  return sendSuccess(res, result, { message: 'Dataset profiled successfully' });
});

export const getDatasetProfile = asyncHandler(async (req: Request, res: Response) => {
  const version = req.query.version ? Number(req.query.version) : undefined;
  const profile = await getLatestProfile(req.user!.sub, req.params.id!, version);
  return sendSuccess(res, { profile }, { message: 'Dataset profile loaded' });
});

export const previewCleanDataset = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as CleanDatasetInput;
  const preview = await previewDatasetCleaning(req.user!.sub, req.params.id!, body.steps, body.fromVersion);
  return sendSuccess(res, preview, { message: 'Cleaning preview generated' });
});

export const applyCleanDataset = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as CleanDatasetInput;
  const result = await applyDatasetCleaning(req.user!.sub, req.params.id!, body.steps, {
    fromVersion: body.fromVersion,
    note: body.note,
    source: 'cleaning',
  });
  return sendSuccess(res, result, {
    statusCode: HTTP_STATUS.CREATED,
    message: 'Cleaning pipeline applied as a new immutable version',
  });
});

export const getDatasetVersions = asyncHandler(async (req: Request, res: Response) => {
  const versions = await listDatasetVersions(req.user!.sub, req.params.id!);
  return sendSuccess(res, { versions }, { message: 'Dataset versions loaded' });
});

export const rollbackDataset = asyncHandler(async (req: Request, res: Response) => {
  const version = Number((req.body as { version: number }).version);
  const result = await rollbackDatasetVersion(req.user!.sub, req.params.id!, version);
  return sendSuccess(res, result, {
    statusCode: HTTP_STATUS.CREATED,
    message: `Rolled back to version ${version}`,
  });
});

export const compareDataset = asyncHandler(async (req: Request, res: Response) => {
  const a = Number(req.query.a);
  const b = Number(req.query.b);
  const result = await compareDatasetVersions(req.user!.sub, req.params.id!, a, b);
  return sendSuccess(res, result, { message: 'Dataset version diff computed' });
});

export const downloadDataset = asyncHandler(async (req: Request, res: Response) => {
  const format = (req.query.format as 'csv' | 'xlsx' | 'json') ?? 'csv';
  const version = req.query.version ? Number(req.query.version) : undefined;
  const exported = await exportDatasetFile(req.user!.sub, req.params.id!, format, version);
  res.setHeader('Content-Type', exported.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.send(exported.buffer);
});

export const getDatasetExecutions = asyncHandler(async (req: Request, res: Response) => {
  const executions = await listExecutionLogs(req.user!.sub, req.params.id!);
  return sendSuccess(res, { executions }, { message: 'Dataset execution logs loaded' });
});
