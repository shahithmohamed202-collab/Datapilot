import crypto from 'node:crypto';
import mongoose, { type SortOrder } from 'mongoose';
import { env } from '../config/env';
import { ERROR_CODES } from '../constants/errorCodes';
import { HTTP_STATUS } from '../constants/httpStatus';
import { runDatasetIngestionAnalysis } from '../jobs/datasetProcessor.job';
import { cleanupTempFile } from '../middleware/upload';
import { DataProfileModel } from '../models/DataProfile.model';
import { DatasetModel } from '../models/Dataset.model';
import { DatasetVersionModel } from '../models/DatasetVersion.model';
import { ExecutionLogModel } from '../models/ExecutionLog.model';
import { RecommendationModel } from '../models/Recommendation.model';
import { getStorageAdapter } from '../storage';
import type { SafeDatasetDto } from '../types/dataset.types';
import { AppError } from '../utils/appError';
import type { ListDatasetsQuery, RenameDatasetInput } from '../validators/dataset.validator';
import { validateUploadedDatasetFile } from './dataProcessing/fileValidation.service';

export interface UploadedFileInput {
  path: string;
  originalname: string;
  size: number;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function uploadAndProcessDataset(
  ownerId: string,
  file: UploadedFileInput | undefined,
  requestedDisplayName?: string,
): Promise<SafeDatasetDto> {
  if (!file) {
    throw new AppError('No dataset file was provided', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  const storage = getStorageAdapter();
  let savedStorageKey: string | null = null;

  try {
    const maxBytes = env.MAX_UPLOAD_SIZE_MB * 1024 * 1024;
    const validated = await validateUploadedDatasetFile(file.path, file.originalname, maxBytes);

    const storageKey = `datasets/${ownerId}/${crypto.randomUUID()}.${validated.format}`;
    await storage.saveFromTempFile(file.path, storageKey);
    savedStorageKey = storageKey;

    const displayName = (requestedDisplayName?.trim() || validated.sanitizedFilename).slice(0, 180);

    const dataset = await DatasetModel.create({
      ownerId: new mongoose.Types.ObjectId(ownerId),
      originalFilename: validated.sanitizedFilename,
      displayName,
      fileFormat: validated.format,
      fileSize: validated.byteSize,
      storageKey,
      processingStatus: 'processing',
      qualityScore: null,
    });

    try {
      const analyzed = await runDatasetIngestionAnalysis({
        storageKey,
        format: validated.format,
      });

      dataset.rowCount = analyzed.rowCount;
      dataset.columnCount = analyzed.columnCount;
      dataset.columns = analyzed.columns;
      dataset.previewRows = analyzed.previewRows;
      dataset.processingStatus = 'ready';
      dataset.processingError = null;
      await dataset.save();

      return dataset.toSafeDto();
    } catch (analysisError) {
      await DatasetModel.deleteOne({ _id: dataset._id }).catch(() => undefined);
      if (savedStorageKey) {
        await storage.delete(savedStorageKey).catch(() => undefined);
      }
      throw analysisError;
    }
  } catch (error) {
    if (savedStorageKey) {
      await storage.delete(savedStorageKey).catch(() => undefined);
    }
    throw error;
  } finally {
    await cleanupTempFile(file.path);
  }
}

export async function listUserDatasets(
  ownerId: string,
  query: ListDatasetsQuery,
): Promise<{
  datasets: SafeDatasetDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const filter: Record<string, unknown> = {
    ownerId: new mongoose.Types.ObjectId(ownerId),
  };

  if (query.format !== 'all') {
    filter.fileFormat = query.format;
  }

  if (query.status !== 'all') {
    filter.processingStatus = query.status;
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ displayName: pattern }, { originalFilename: pattern }];
  }

  const sortMap: Record<ListDatasetsQuery['sort'], Record<string, SortOrder>> = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    name: { displayName: 1 },
    size: { fileSize: -1 },
  };

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    DatasetModel.find(filter).sort(sortMap[query.sort]).skip(skip).limit(query.limit),
    DatasetModel.countDocuments(filter),
  ]);

  return {
    datasets: docs.map((doc) => doc.toSafeDto()),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getOwnedDatasetById(
  ownerId: string,
  datasetId: string,
): Promise<SafeDatasetDto> {
  const dataset = await DatasetModel.findById(datasetId);
  if (!dataset) {
    throw new AppError('Dataset not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (String(dataset.ownerId) !== ownerId) {
    throw new AppError('You do not have permission to access this dataset', {
      statusCode: HTTP_STATUS.FORBIDDEN,
      code: ERROR_CODES.FORBIDDEN,
    });
  }

  return dataset.toSafeDto();
}

export async function renameOwnedDataset(
  ownerId: string,
  datasetId: string,
  input: RenameDatasetInput,
): Promise<SafeDatasetDto> {
  const dataset = await DatasetModel.findById(datasetId);
  if (!dataset) {
    throw new AppError('Dataset not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (String(dataset.ownerId) !== ownerId) {
    throw new AppError('You do not have permission to modify this dataset', {
      statusCode: HTTP_STATUS.FORBIDDEN,
      code: ERROR_CODES.FORBIDDEN,
    });
  }

  dataset.displayName = input.displayName;
  await dataset.save();
  return dataset.toSafeDto();
}

export async function deleteOwnedDataset(ownerId: string, datasetId: string): Promise<void> {
  const dataset = await DatasetModel.findById(datasetId).select('+storageKey');
  if (!dataset) {
    throw new AppError('Dataset not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (String(dataset.ownerId) !== ownerId) {
    throw new AppError('You do not have permission to delete this dataset', {
      statusCode: HTTP_STATUS.FORBIDDEN,
      code: ERROR_CODES.FORBIDDEN,
    });
  }

  const storage = getStorageAdapter();
  const versions = await DatasetVersionModel.find({ datasetId: dataset._id }).select('+storageKey').catch(() => []);
  const keys = new Set<string>([dataset.storageKey]);
  for (const v of versions) {
    if (v.storageKey) keys.add(v.storageKey);
  }
  await Promise.all(Array.from(keys).map((key) => storage.delete(key).catch(() => undefined)));
  await Promise.all([
    DatasetVersionModel.deleteMany({ datasetId: dataset._id }).catch(() => undefined),
    DataProfileModel.deleteMany({ datasetId: dataset._id }).catch(() => undefined),
    ExecutionLogModel.deleteMany({ datasetId: dataset._id }).catch(() => undefined),
    RecommendationModel.deleteMany({ datasetId: dataset._id }).catch(() => undefined),
    DatasetModel.deleteOne({ _id: dataset._id }),
  ]);
}
