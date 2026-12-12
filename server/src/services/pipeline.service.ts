import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ERROR_CODES } from '../constants/errorCodes';
import { buildSimplePdfBuffer } from '../utils/simplePdf';
import { HTTP_STATUS } from '../constants/httpStatus';
import { DataProfileModel } from '../models/DataProfile.model';
import { DatasetModel, type DatasetDocument } from '../models/Dataset.model';
import { DatasetVersionModel } from '../models/DatasetVersion.model';
import { ExecutionLogModel } from '../models/ExecutionLog.model';
import { RecommendationModel } from '../models/Recommendation.model';
import { WorkflowModel, type WorkflowEdge, type WorkflowNode } from '../models/Workflow.model';
import { getStorageAdapter } from '../storage';
import type { DatasetColumnMetadata } from '../types/dataset.types';
import { AppError } from '../utils/appError';
import { parseCsvContent, serializeToCsv, type DataRow } from './dataProcessing/csvParser.service';
import { parseExcelBuffer, serializeToExcelBuffer } from './dataProcessing/excelParser.service';
import { normalizeHeaders } from './dataProcessing/headerNormalizer.service';
import { profileDatasetTable } from './dataProcessing/profiling.service';
import { applyTransformations, type TransformationStep } from './dataProcessing/transformation.service';
import { classifyCellValue, isEmptyCell, mergeInferredTypes } from './dataProcessing/typeInference.service';
import { compareDatasetTables } from './dataProcessing/versionDiff.service';

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function getOwnedDatasetDoc(ownerId: string, datasetId: string, includeStorage = false): Promise<DatasetDocument> {
  const query = DatasetModel.findById(datasetId);
  const dataset = includeStorage ? await query.select('+storageKey') : await query;
  if (!dataset) {
    throw new AppError('Dataset not found', { statusCode: HTTP_STATUS.NOT_FOUND, code: ERROR_CODES.NOT_FOUND });
  }
  if (String(dataset.ownerId) !== ownerId) {
    throw new AppError('You do not have permission to access this dataset', {
      statusCode: HTTP_STATUS.FORBIDDEN,
      code: ERROR_CODES.FORBIDDEN,
    });
  }
  return dataset;
}

async function readTableFromStorage(
  storageKey: string,
  format: 'csv' | 'xlsx',
): Promise<{ headers: string[]; rows: DataRow[] }> {
  const storage = getStorageAdapter();
  const buffer = await streamToBuffer(storage.openReadStream(storageKey));
  if (format === 'csv') {
    const parsed = parseCsvContent(buffer.toString('utf8'));
    return { headers: parsed.headers, rows: parsed.rows };
  }
  const parsed = await parseExcelBuffer(buffer);
  return { headers: parsed.headers, rows: parsed.rows };
}

function buildColumnMetadata(headers: string[], rows: DataRow[]): DatasetColumnMetadata[] {
  const normalized = normalizeHeaders(headers);
  return headers.map((header, idx) => {
    const observed = new Set<Exclude<ReturnType<typeof classifyCellValue>, 'empty'>>();
    let nullCount = 0;
    const samples: string[] = [];
    for (const row of rows) {
      const val = row[header];
      if (isEmptyCell(val)) {
        nullCount += 1;
        continue;
      }
      observed.add(classifyCellValue(val));
      if (samples.length < 3) {
        const text = String(val);
        if (!samples.includes(text)) samples.push(text);
      }
    }
    return {
      name: header,
      normalizedName: normalized[idx]?.normalizedName ?? header.toLowerCase(),
      inferredType: mergeInferredTypes(observed),
      nullCount,
      sampleValues: samples,
    };
  });
}

async function serializeTable(headers: string[], rows: DataRow[], format: 'csv' | 'xlsx'): Promise<Buffer> {
  if (format === 'csv') {
    return Buffer.from(serializeToCsv(rows, headers), 'utf8');
  }
  return serializeToExcelBuffer(rows, headers);
}

async function ensureBaselineVersion(dataset: DatasetDocument): Promise<void> {
  const existing = await DatasetVersionModel.findOne({ datasetId: dataset._id, version: 1 });
  if (existing) return;
  await DatasetVersionModel.create({
    datasetId: dataset._id,
    ownerId: dataset.ownerId,
    version: 1,
    parentVersion: null,
    storageKey: dataset.storageKey,
    fileSize: dataset.fileSize,
    rowCount: dataset.rowCount,
    columnCount: dataset.columnCount,
    headers: dataset.columns.map((c) => c.name),
    source: 'upload',
    stepsApplied: [],
    qualityScore: dataset.qualityScore ?? null,
    note: 'Initial upload',
  });
}

async function loadDatasetTable(ownerId: string, datasetId: string, requestedVersion?: number) {
  const dataset = await getOwnedDatasetDoc(ownerId, datasetId, true);
  const targetVersion = requestedVersion ?? dataset.latestVersion ?? 1;

  if (requestedVersion !== undefined) {
    await ensureBaselineVersion(dataset);
    const ver = await DatasetVersionModel.findOne({ datasetId: dataset._id, version: targetVersion }).select('+storageKey');
    if (!ver) {
      throw new AppError(`Version ${targetVersion} not found`, { statusCode: HTTP_STATUS.NOT_FOUND, code: ERROR_CODES.NOT_FOUND });
    }
    const table = await readTableFromStorage(ver.storageKey, dataset.fileFormat);
    return { dataset, version: targetVersion, ...table };
  }

  const table = await readTableFromStorage(dataset.storageKey, dataset.fileFormat);
  return { dataset, version: dataset.latestVersion ?? 1, ...table };
}

export async function profileDataset(ownerId: string, datasetId: string, version?: number) {
  const t0 = Date.now();
  const { dataset, version: targetVersion, headers, rows } = await loadDatasetTable(ownerId, datasetId, version);
  const result = profileDatasetTable(headers, rows);
  const durationMs = Date.now() - t0;

  const doc = await DataProfileModel.create({
    datasetId: dataset._id,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    version: targetVersion,
    ...result,
    durationMs,
  });

  if (targetVersion === (dataset.latestVersion ?? 1)) {
    dataset.qualityScore = result.score.overall;
    await dataset.save();
  }

  return { profile: doc.toObject(), dataset: dataset.toSafeDto() };
}

export async function getLatestProfile(ownerId: string, datasetId: string, version?: number) {
  const dataset = await getOwnedDatasetDoc(ownerId, datasetId);
  const targetVersion = version ?? dataset.latestVersion ?? 1;
  const profile = await DataProfileModel.findOne({
    datasetId: dataset._id,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    version: targetVersion,
  })
    .sort({ createdAt: -1 })
    .lean();
  return profile;
}

export async function previewDatasetCleaning(
  ownerId: string,
  datasetId: string,
  steps: TransformationStep[],
  fromVersion?: number,
) {
  const { version, headers, rows } = await loadDatasetTable(ownerId, datasetId, fromVersion);
  const result = applyTransformations(headers, rows, steps);
  return {
    fromVersion: version,
    headers: result.headers,
    audit: result.audit,
    sampleRows: result.rows.slice(0, 25),
  };
}

export async function applyDatasetCleaning(
  ownerId: string,
  datasetId: string,
  steps: TransformationStep[],
  options: {
    fromVersion?: number;
    note?: string;
    source?: 'cleaning' | 'workflow';
    workflowId?: string;
    workflowName?: string;
  } = {},
) {
  const t0 = Date.now();
  const { dataset, version: fromVersion, headers, rows } = await loadDatasetTable(
    ownerId,
    datasetId,
    options.fromVersion,
  );
  await ensureBaselineVersion(dataset);

  const qualityBefore = dataset.qualityScore ?? null;
  const transformed = applyTransformations(headers, rows, steps);
  const buffer = await serializeTable(transformed.headers, transformed.rows, dataset.fileFormat);

  const nextVersion = (dataset.latestVersion ?? 1) + 1;
  const storageKey = `datasets/${ownerId}/${crypto.randomUUID()}.${dataset.fileFormat}`;
  const stored = await getStorageAdapter().saveBuffer(buffer, storageKey);

  const profileResult = profileDatasetTable(transformed.headers, transformed.rows);
  const qualityAfter = profileResult.score.overall;

  await DatasetVersionModel.create({
    datasetId: dataset._id,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    version: nextVersion,
    parentVersion: fromVersion,
    storageKey: stored.storageKey,
    fileSize: stored.byteSize,
    rowCount: transformed.rows.length,
    columnCount: transformed.headers.length,
    headers: transformed.headers,
    source: options.source ?? 'cleaning',
    stepsApplied: steps as unknown as Array<Record<string, unknown>>,
    qualityScore: qualityAfter,
    note: options.note ?? null,
  });

  await DataProfileModel.create({
    datasetId: dataset._id,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    version: nextVersion,
    ...profileResult,
    durationMs: Date.now() - t0,
  });

  const execution = await ExecutionLogModel.create({
    ownerId: new mongoose.Types.ObjectId(ownerId),
    datasetId: dataset._id,
    datasetName: dataset.displayName,
    workflowId: options.workflowId ? new mongoose.Types.ObjectId(options.workflowId) : null,
    workflowName: options.workflowName ?? null,
    kind: options.source === 'workflow' ? 'workflow' : 'cleaning',
    status: 'succeeded',
    fromVersion,
    toVersion: nextVersion,
    steps: steps as unknown as Array<Record<string, unknown>>,
    audit: transformed.audit,
    qualityBefore,
    qualityAfter,
    durationMs: Date.now() - t0,
    error: null,
  });

  dataset.storageKey = stored.storageKey;
  dataset.fileSize = stored.byteSize;
  dataset.rowCount = transformed.rows.length;
  dataset.columnCount = transformed.headers.length;
  dataset.columns = buildColumnMetadata(transformed.headers, transformed.rows);
  dataset.previewRows = transformed.rows.slice(0, 25);
  dataset.qualityScore = qualityAfter;
  dataset.latestVersion = nextVersion;
  await dataset.save();

  return {
    version: nextVersion,
    audit: transformed.audit,
    qualityBefore,
    qualityAfter,
    execution: execution.toObject(),
    dataset: dataset.toSafeDto(),
  };
}

export async function listDatasetVersions(ownerId: string, datasetId: string) {
  const dataset = await getOwnedDatasetDoc(ownerId, datasetId, true);
  await ensureBaselineVersion(dataset);
  const versions = await DatasetVersionModel.find({ datasetId: dataset._id }).sort({ version: -1 }).lean();
  return versions;
}

export async function rollbackDatasetVersion(ownerId: string, datasetId: string, targetVersion: number) {
  const { dataset, headers, rows } = await loadDatasetTable(ownerId, datasetId, targetVersion);
  await ensureBaselineVersion(dataset);

  const buffer = await serializeTable(headers, rows, dataset.fileFormat);
  const nextVersion = (dataset.latestVersion ?? 1) + 1;
  const storageKey = `datasets/${ownerId}/${crypto.randomUUID()}.${dataset.fileFormat}`;
  const stored = await getStorageAdapter().saveBuffer(buffer, storageKey);
  const profileResult = profileDatasetTable(headers, rows);

  await DatasetVersionModel.create({
    datasetId: dataset._id,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    version: nextVersion,
    parentVersion: targetVersion,
    storageKey: stored.storageKey,
    fileSize: stored.byteSize,
    rowCount: rows.length,
    columnCount: headers.length,
    headers,
    source: 'rollback',
    stepsApplied: [],
    qualityScore: profileResult.score.overall,
    note: `Rollback to version ${targetVersion}`,
  });

  await DataProfileModel.create({
    datasetId: dataset._id,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    version: nextVersion,
    ...profileResult,
    durationMs: 0,
  });

  dataset.storageKey = stored.storageKey;
  dataset.fileSize = stored.byteSize;
  dataset.rowCount = rows.length;
  dataset.columnCount = headers.length;
  dataset.columns = buildColumnMetadata(headers, rows);
  dataset.previewRows = rows.slice(0, 25);
  dataset.qualityScore = profileResult.score.overall;
  dataset.latestVersion = nextVersion;
  await dataset.save();

  return { version: nextVersion, dataset: dataset.toSafeDto() };
}

export async function compareDatasetVersions(
  ownerId: string,
  datasetId: string,
  versionA: number,
  versionB: number,
) {
  const [a, b] = await Promise.all([
    loadDatasetTable(ownerId, datasetId, versionA),
    loadDatasetTable(ownerId, datasetId, versionB),
  ]);
  const diff = compareDatasetTables(a.headers, a.rows, b.headers, b.rows);
  return { versionA, versionB, diff };
}

export async function exportDatasetFile(
  ownerId: string,
  datasetId: string,
  format: 'csv' | 'xlsx' | 'json',
  version?: number,
) {
  const { dataset, version: targetVersion, headers, rows } = await loadDatasetTable(ownerId, datasetId, version);
  const safeBase = dataset.displayName.replace(/[^\w.-]+/g, '_').slice(0, 60) || 'dataset';
  const filename = `${safeBase}_v${targetVersion}.${format}`;
  if (format === 'json') {
    return {
      filename,
      contentType: 'application/json; charset=utf-8',
      buffer: Buffer.from(JSON.stringify(rows, null, 2), 'utf8'),
    };
  }
  if (format === 'xlsx') {
    return {
      filename,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: await serializeToExcelBuffer(rows, headers),
    };
  }
  return {
    filename,
    contentType: 'text/csv; charset=utf-8',
    buffer: Buffer.from(serializeToCsv(rows, headers), 'utf8'),
  };
}

export async function generateRecommendationsForDataset(ownerId: string, datasetId: string) {
  const { profile, dataset } = await profileDataset(ownerId, datasetId);
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  await RecommendationModel.deleteMany({ datasetId: dataset.id, ownerId: ownerObjectId, status: 'pending' });

  const colTypeMap = new Map(profile.columns.map((c) => [c.name, c.inferredType]));
  let addedEmptyDrop = false;
  const items = profile.issues
    .map((issue) => {
      let step: TransformationStep | null = null;
      let title = issue.description;
      if (issue.type === 'duplicate_rows') {
        step = { type: 'deduplicate_rows' };
        title = 'Remove duplicate rows';
      } else if (issue.type === 'whitespace') {
        step = { type: 'trim_whitespace' };
        title = `Trim whitespace${issue.column ? ` (${issue.column})` : ''}`;
      } else if (issue.type === 'missing_values' && issue.column) {
        const t = colTypeMap.get(issue.column);
        const strategy = t === 'integer' || t === 'number' ? 'median' : 'mode';
        step = { type: 'fill_missing', column: issue.column, strategy };
        title = `Fill missing values in "${issue.column}" using ${strategy}`;
      } else if (issue.type === 'inconsistent_categories' && issue.column) {
        step = { type: 'standardize_categories', column: issue.column };
        title = `Standardize categories in "${issue.column}"`;
      } else if (issue.type === 'outliers' && issue.column) {
        step = { type: 'handle_outliers', column: issue.column, action: 'clip' };
        title = `Clip numeric outliers in "${issue.column}"`;
      } else if (issue.type === 'empty_column' && !addedEmptyDrop) {
        addedEmptyDrop = true;
        step = { type: 'drop_empty_columns' };
        title = 'Drop completely empty columns';
      }
      if (!step) return null;
      return {
        ownerId: ownerObjectId,
        datasetId: new mongoose.Types.ObjectId(dataset.id),
        version: profile.version,
        title,
        description: `${issue.description}. Applying this deterministic rule updates the dataset cleanly into a new version.`,
        severity: issue.severity,
        column: issue.column,
        affectedCount: issue.affectedCount,
        step,
        status: 'pending' as const,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (items.length === 0) return [];
  const created = await RecommendationModel.insertMany(items);
  return created.map((d) => d.toObject());
}

export async function listRecommendations(ownerId: string, datasetId?: string) {
  const filter: Record<string, unknown> = {
    ownerId: new mongoose.Types.ObjectId(ownerId),
    status: { $ne: 'dismissed' },
  };
  if (datasetId) filter.datasetId = new mongoose.Types.ObjectId(datasetId);
  return RecommendationModel.find(filter).sort({ createdAt: -1 }).limit(100).lean();
}

export async function approveRecommendation(ownerId: string, recommendationId: string) {
  const rec = await RecommendationModel.findOne({
    _id: recommendationId,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    status: 'pending',
  });
  if (!rec) {
    throw new AppError('Recommendation not found or already reviewed', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }
  const applied = await applyDatasetCleaning(ownerId, String(rec.datasetId), [rec.step as unknown as TransformationStep], {
    note: `Approved recommendation: ${rec.title}`,
    source: 'cleaning',
  });
  rec.status = 'applied';
  await rec.save();
  return { recommendation: rec.toObject(), ...applied };
}

export async function dismissRecommendation(ownerId: string, recommendationId: string) {
  const rec = await RecommendationModel.findOneAndUpdate(
    { _id: recommendationId, ownerId: new mongoose.Types.ObjectId(ownerId) },
    { status: 'dismissed' },
    { new: true },
  );
  if (!rec) {
    throw new AppError('Recommendation not found', { statusCode: HTTP_STATUS.NOT_FOUND, code: ERROR_CODES.NOT_FOUND });
  }
  return rec.toObject();
}

export async function listWorkflows(ownerId: string) {
  return WorkflowModel.find({ ownerId: new mongoose.Types.ObjectId(ownerId) }).sort({ updatedAt: -1 }).lean();
}

export async function createWorkflow(
  ownerId: string,
  input: { name: string; description?: string; nodes: WorkflowNode[]; edges: WorkflowEdge[] },
) {
  const wf = await WorkflowModel.create({
    ownerId: new mongoose.Types.ObjectId(ownerId),
    name: input.name,
    description: input.description ?? '',
    nodes: input.nodes,
    edges: input.edges,
  });
  return wf.toObject();
}

export async function updateWorkflow(
  ownerId: string,
  workflowId: string,
  input: { name: string; description?: string; nodes: WorkflowNode[]; edges: WorkflowEdge[] },
) {
  const wf = await WorkflowModel.findOneAndUpdate(
    { _id: workflowId, ownerId: new mongoose.Types.ObjectId(ownerId) },
    { name: input.name, description: input.description ?? '', nodes: input.nodes, edges: input.edges },
    { new: true },
  ).lean();
  if (!wf) {
    throw new AppError('Workflow not found', { statusCode: HTTP_STATUS.NOT_FOUND, code: ERROR_CODES.NOT_FOUND });
  }
  return wf;
}

export async function deleteWorkflow(ownerId: string, workflowId: string) {
  const wf = await WorkflowModel.findOneAndDelete({
    _id: workflowId,
    ownerId: new mongoose.Types.ObjectId(ownerId),
  });
  if (!wf) {
    throw new AppError('Workflow not found', { statusCode: HTTP_STATUS.NOT_FOUND, code: ERROR_CODES.NOT_FOUND });
  }
}

function orderWorkflowNodes(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[] {
  const map = new Map(nodes.map((n) => [n.id, n]));
  const indeg = new Map(nodes.map((n) => [n.id, 0]));
  const adj = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (!map.has(e.source) || !map.has(e.target) || e.source === e.target) continue;
    adj.get(e.source)!.push(e.target);
    indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
  }
  const q = nodes.filter((n) => (indeg.get(n.id) ?? 0) === 0).map((n) => n.id);
  const ordered: WorkflowNode[] = [];
  while (q.length > 0) {
    const id = q.shift()!;
    const node = map.get(id);
    if (node) ordered.push(node);
    for (const next of adj.get(id) ?? []) {
      const d = (indeg.get(next) ?? 1) - 1;
      indeg.set(next, d);
      if (d === 0) q.push(next);
    }
  }
  if (ordered.length !== nodes.length) {
    throw new AppError('Workflow graph contains a cycle or disconnected branch', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }
  return ordered;
}

export async function runWorkflow(ownerId: string, workflowId: string, datasetId: string) {
  const workflow = await WorkflowModel.findOne({
    _id: workflowId,
    ownerId: new mongoose.Types.ObjectId(ownerId),
  });
  if (!workflow) {
    throw new AppError('Workflow not found', { statusCode: HTTP_STATUS.NOT_FOUND, code: ERROR_CODES.NOT_FOUND });
  }

  const ordered = orderWorkflowNodes(workflow.nodes, workflow.edges);
  const steps: TransformationStep[] = [];
  for (const node of ordered) {
    if (
      node.type === 'trim_whitespace' ||
      node.type === 'normalize_nulls' ||
      node.type === 'deduplicate_rows' ||
      node.type === 'snake_case_headers' ||
      node.type === 'fill_missing' ||
      node.type === 'standardize_categories' ||
      node.type === 'handle_outliers' ||
      node.type === 'drop_empty_columns'
    ) {
      steps.push({ type: node.type, ...(node.config ?? {}) } as TransformationStep);
    }
  }

  if (steps.length > 0) {
    return applyDatasetCleaning(ownerId, datasetId, steps, {
      note: `Workflow: ${workflow.name}`,
      source: 'workflow',
      workflowId: String(workflow._id),
      workflowName: workflow.name,
    });
  }

  const prof = await profileDataset(ownerId, datasetId);
  const execution = await ExecutionLogModel.create({
    ownerId: new mongoose.Types.ObjectId(ownerId),
    datasetId: new mongoose.Types.ObjectId(datasetId),
    datasetName: prof.dataset.displayName,
    workflowId: workflow._id,
    workflowName: workflow.name,
    kind: 'workflow',
    status: 'succeeded',
    fromVersion: prof.dataset.latestVersion ?? 1,
    toVersion: prof.dataset.latestVersion ?? 1,
    steps: [],
    audit: { rowsBefore: prof.dataset.rowCount, rowsAfter: prof.dataset.rowCount, duplicatesRemoved: 0, cellsModified: 0 },
    qualityBefore: prof.profile.score.overall,
    qualityAfter: prof.profile.score.overall,
    durationMs: prof.profile.durationMs,
    error: null,
  });

  return {
    version: prof.dataset.latestVersion ?? 1,
    audit: execution.audit,
    qualityBefore: prof.profile.score.overall,
    qualityAfter: prof.profile.score.overall,
    execution: execution.toObject(),
    dataset: prof.dataset,
  };
}

export async function listExecutionLogs(ownerId: string, datasetId?: string) {
  const filter: Record<string, unknown> = { ownerId: new mongoose.Types.ObjectId(ownerId) };
  if (datasetId) filter.datasetId = new mongoose.Types.ObjectId(datasetId);
  return ExecutionLogModel.find(filter).sort({ createdAt: -1 }).limit(100).lean();
}

export async function getReportsOverview(ownerId: string) {
  const ownerObjectId = new mongoose.Types.ObjectId(ownerId);
  const [datasets, executions, workflows, profiles] = await Promise.all([
    DatasetModel.find({ ownerId: ownerObjectId }).sort({ updatedAt: -1 }).lean(),
    ExecutionLogModel.find({ ownerId: ownerObjectId }).sort({ createdAt: -1 }).limit(50).lean(),
    WorkflowModel.countDocuments({ ownerId: ownerObjectId }),
    DataProfileModel.find({ ownerId: ownerObjectId }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  const scored = datasets.filter((d) => typeof d.qualityScore === 'number');
  const avgQuality =
    scored.length > 0 ? Math.round((scored.reduce((s, d) => s + (d.qualityScore ?? 0), 0) / scored.length) * 10) / 10 : null;
  const totalRows = datasets.reduce((s, d) => s + (d.rowCount ?? 0), 0);
  const rowsCleaned = executions.reduce((s, e) => s + (e.audit?.duplicatesRemoved ?? 0), 0);
  const cellsModified = executions.reduce((s, e) => s + (e.audit?.cellsModified ?? 0), 0);

  return {
    summary: {
      totalDatasets: datasets.length,
      totalRows,
      avgQuality,
      totalExecutions: executions.length,
      totalWorkflows: workflows,
      totalProfiles: profiles.length,
      duplicatesRemoved: rowsCleaned,
      cellsModified,
    },
    datasets: datasets.map((d) => ({
      id: String(d._id),
      displayName: d.displayName,
      fileFormat: d.fileFormat,
      rowCount: d.rowCount,
      columnCount: d.columnCount,
      qualityScore: d.qualityScore ?? null,
      latestVersion: d.latestVersion ?? 1,
      updatedAt: d.updatedAt,
    })),
    recentExecutions: executions.slice(0, 10),
  };
}

export async function generateReportsPdf(ownerId: string): Promise<Buffer> {
  const overview = await getReportsOverview(ownerId);
  const lines: string[] = [
    'DataPilot Quality & Operations Report',
    `Generated: ${new Date().toISOString()}`,
    '------------------------------------------------------------',
    `Total datasets: ${overview.summary.totalDatasets}`,
    `Total rows stored: ${overview.summary.totalRows.toLocaleString()}`,
    `Average quality score: ${overview.summary.avgQuality !== null ? `${overview.summary.avgQuality}%` : 'N/A'}`,
    `Pipeline executions: ${overview.summary.totalExecutions}`,
    `Duplicates removed: ${overview.summary.duplicatesRemoved}`,
    `Cells modified: ${overview.summary.cellsModified}`,
    '',
    'Datasets:',
  ];
  for (const ds of overview.datasets.slice(0, 25)) {
    lines.push(
      `- ${ds.displayName} (${ds.fileFormat.toUpperCase()}) v${ds.latestVersion} | ${ds.rowCount}x${ds.columnCount} | Quality: ${ds.qualityScore !== null ? `${ds.qualityScore}%` : 'Unprofiled'}`,
    );
  }
  return buildSimplePdfBuffer(lines);
}
