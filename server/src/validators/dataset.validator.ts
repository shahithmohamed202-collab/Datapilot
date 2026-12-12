import { z } from 'zod';

export const datasetIdParamSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid dataset ID format'),
});

export const listDatasetsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  format: z.enum(['all', 'csv', 'xlsx']).default('all'),
  status: z.enum(['all', 'pending', 'processing', 'ready', 'failed']).default('all'),
  sort: z.enum(['newest', 'oldest', 'name', 'size']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const renameDatasetSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'Dataset display name is required')
      .max(180, 'Display name must be at most 180 characters'),
  })
  .strict();

export const transformationStepSchema = z.object({
  type: z.enum([
    'trim_whitespace',
    'normalize_nulls',
    'deduplicate_rows',
    'snake_case_headers',
    'fill_missing',
    'standardize_categories',
    'handle_outliers',
    'drop_empty_columns',
  ]),
  nullTokens: z.array(z.string()).optional(),
  dedupeByColumns: z.array(z.string()).optional(),
  column: z.string().trim().min(1).optional(),
  strategy: z.enum(['mean', 'median', 'mode', 'constant']).optional(),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
  action: z.enum(['clip', 'remove']).optional(),
});

export const cleanDatasetBodySchema = z.object({
  steps: z.array(transformationStepSchema).min(1, 'At least one transformation step is required').max(30),
  fromVersion: z.coerce.number().int().min(1).optional(),
  note: z.string().trim().max(300).optional(),
});

export const versionQuerySchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
});

export const rollbackBodySchema = z.object({
  version: z.coerce.number().int().min(1),
});

export const compareVersionsQuerySchema = z.object({
  a: z.coerce.number().int().min(1),
  b: z.coerce.number().int().min(1),
});

export const downloadDatasetQuerySchema = z.object({
  format: z.enum(['csv', 'xlsx', 'json']).default('csv'),
  version: z.coerce.number().int().min(1).optional(),
});

export type ListDatasetsQuery = z.infer<typeof listDatasetsQuerySchema>;
export type RenameDatasetInput = z.infer<typeof renameDatasetSchema>;
export type CleanDatasetInput = z.infer<typeof cleanDatasetBodySchema>;
