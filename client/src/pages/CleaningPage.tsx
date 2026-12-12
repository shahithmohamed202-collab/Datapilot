import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { GitCompare, History, Play, Plus, RotateCcw, Trash2, Wand2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/design-system/toast';
import { useDatasets } from '@/features/datasets/api/useDatasets';
import {
  useApplyCleanDataset,
  useCompareVersions,
  useDatasetVersions,
  usePreviewCleanDataset,
  useRollbackDataset,
} from '@/features/pipeline/api/usePipeline';
import type { TransformationAuditDto, TransformationStepDto, VersionDiffDto } from '@/types/api';

const STEP_OPTIONS: Array<{ type: TransformationStepDto['type']; label: string; needsColumn?: boolean }> = [
  { type: 'trim_whitespace', label: 'Trim whitespace' },
  { type: 'normalize_nulls', label: 'Normalize null tokens (N/A, null, -)' },
  { type: 'deduplicate_rows', label: 'Deduplicate exact rows' },
  { type: 'snake_case_headers', label: 'Convert headers to snake_case' },
  { type: 'fill_missing', label: 'Fill missing values in column', needsColumn: true },
  { type: 'standardize_categories', label: 'Standardize category casing', needsColumn: true },
  { type: 'handle_outliers', label: 'Clip/remove numeric outliers (IQR)', needsColumn: true },
  { type: 'drop_empty_columns', label: 'Drop empty columns' },
];

export function CleaningPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: listData } = useDatasets({ limit: 50 });
  const datasets = useMemo(() => listData?.datasets ?? [], [listData?.datasets]);

  const paramId = searchParams.get('datasetId') ?? undefined;
  const [selectedId, setSelectedId] = useState<string | undefined>(paramId);

  useEffect(() => {
    if (!selectedId && datasets.length > 0) setSelectedId(datasets[0]?.id);
  }, [datasets, selectedId]);

  const activeDataset = datasets.find((d) => d.id === selectedId);
  const columns = useMemo(() => activeDataset?.columns.map((c) => c.name) ?? [], [activeDataset]);

  const [stepType, setStepType] = useState<TransformationStepDto['type']>('trim_whitespace');
  const [column, setColumn] = useState('');
  const [strategy, setStrategy] = useState<'median' | 'mean' | 'mode' | 'constant'>('median');
  const [constantVal, setConstantVal] = useState('');
  const [outlierAction, setOutlierAction] = useState<'clip' | 'remove'>('clip');
  const [queue, setQueue] = useState<TransformationStepDto[]>([]);
  const [note, setNote] = useState('');

  const [preview, setPreview] = useState<{
    headers: string[];
    audit: TransformationAuditDto;
    sampleRows: Array<Record<string, unknown>>;
  } | null>(null);

  const [versionA, setVersionA] = useState<number>(1);
  const [versionB, setVersionB] = useState<number>(1);
  const [diff, setDiff] = useState<VersionDiffDto | null>(null);

  useEffect(() => {
    if (columns.length > 0 && !columns.includes(column)) setColumn(columns[0] ?? '');
  }, [columns, column]);

  const { data: versions = [] } = useDatasetVersions(selectedId);
  const previewMutation = usePreviewCleanDataset();
  const applyMutation = useApplyCleanDataset();
  const rollbackMutation = useRollbackDataset();
  const compareMutation = useCompareVersions();

  useEffect(() => {
    if (versions.length >= 2) {
      setVersionA(versions[versions.length - 1]!.version);
      setVersionB(versions[0]!.version);
    } else if (versions.length === 1) {
      setVersionA(versions[0]!.version);
      setVersionB(versions[0]!.version);
    }
  }, [versions]);

  const buildCurrentStep = (): TransformationStepDto => {
    const step: TransformationStepDto = { type: stepType };
    if (stepType === 'fill_missing') {
      step.column = column;
      step.strategy = strategy;
      if (strategy === 'constant') step.value = constantVal;
    } else if (stepType === 'standardize_categories') {
      step.column = column;
    } else if (stepType === 'handle_outliers') {
      step.column = column;
      step.action = outlierAction;
    }
    return step;
  };

  const activeSteps = queue.length > 0 ? queue : [buildCurrentStep()];

  const handlePreview = async () => {
    if (!selectedId) return;
    try {
      const res = await previewMutation.mutateAsync({ datasetId: selectedId, steps: activeSteps });
      setPreview(res.data);
    } catch (error) {
      notify({
        title: 'Preview failed',
        description: error instanceof Error ? error.message : 'Unable to preview cleaning steps',
        variant: 'error',
      });
    }
  };

  const handleApply = async () => {
    if (!selectedId) return;
    try {
      const res = await applyMutation.mutateAsync({
        datasetId: selectedId,
        steps: activeSteps,
        note: note.trim() || undefined,
      });
      setQueue([]);
      setPreview(null);
      setNote('');
      notify({
        title: `Saved version v${res.data.version}`,
        description: `${res.data.audit.cellsModified} cells modified · ${res.data.audit.duplicatesRemoved} duplicates removed`,
        variant: 'success',
      });
    } catch (error) {
      notify({
        title: 'Cleaning failed',
        description: error instanceof Error ? error.message : 'Unable to apply transformations',
        variant: 'error',
      });
    }
  };

  const handleRollback = async (version: number) => {
    if (!selectedId) return;
    try {
      const res = await rollbackMutation.mutateAsync({ datasetId: selectedId, version });
      notify({
        title: `Rolled back to v${version}`,
        description: `Created new immutable version v${res.data.version}`,
        variant: 'success',
      });
    } catch (error) {
      notify({
        title: 'Rollback failed',
        description: error instanceof Error ? error.message : 'Unable to rollback',
        variant: 'error',
      });
    }
  };

  const handleCompare = async () => {
    if (!selectedId) return;
    try {
      const res = await compareMutation.mutateAsync({ datasetId: selectedId, a: versionA, b: versionB });
      setDiff(res.data.diff);
    } catch (error) {
      notify({
        title: 'Version diff failed',
        description: error instanceof Error ? error.message : 'Unable to compare versions',
        variant: 'error',
      });
    }
  };

  const needsCol = STEP_OPTIONS.find((o) => o.type === stepType)?.needsColumn;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <PageHeader
        title="Data Cleaning"
        description="Build deterministic transformation pipelines, preview cell diffs, and create immutable dataset versions."
        actions={
          <select
            aria-label="Select dataset to clean"
            value={selectedId ?? ''}
            onChange={(e) => {
              const next = e.target.value || undefined;
              setSelectedId(next);
              setPreview(null);
              setDiff(null);
              if (next) setSearchParams({ datasetId: next });
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
          >
            <option value="">Select dataset...</option>
            {datasets.map((ds) => (
              <option key={ds.id} value={ds.id}>
                {ds.displayName} (v{ds.latestVersion ?? 1})
              </option>
            ))}
          </select>
        }
      />

      {!selectedId ? (
        <EmptyState
          icon={<Wand2 className="h-4 w-4" />}
          title="No dataset selected"
          description="Upload or select a dataset to build and preview deterministic cleaning steps."
          action={
            <Button asChild size="sm">
              <Link to="/datasets">Go to Datasets</Link>
            </Button>
          }
        />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Transformation Builder</CardTitle>
              <CardDescription>
                Queue one or more operations, preview exact row/cell impact, and commit a new version.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Operation</label>
                  <select
                    value={stepType}
                    onChange={(e) => setStepType(e.target.value as TransformationStepDto['type'])}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                  >
                    {STEP_OPTIONS.map((o) => (
                      <option key={o.type} value={o.type}>{o.label}</option>
                    ))}
                  </select>
                </div>

                {needsCol && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Column</label>
                    <select
                      value={column}
                      onChange={(e) => setColumn(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                    >
                      {columns.map((col) => (
                        <option key={col} value={col}>{col}</option>
                      ))}
                    </select>
                  </div>
                )}

                {stepType === 'fill_missing' && (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">Strategy</label>
                      <select
                        value={strategy}
                        onChange={(e) => setStrategy(e.target.value as typeof strategy)}
                        className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                      >
                        <option value="median">Median</option>
                        <option value="mean">Mean</option>
                        <option value="mode">Mode</option>
                        <option value="constant">Constant</option>
                      </select>
                    </div>
                    {strategy === 'constant' && (
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">Constant Value</label>
                        <Input value={constantVal} onChange={(e) => setConstantVal(e.target.value)} placeholder="Value" />
                      </div>
                    )}
                  </>
                )}

                {stepType === 'handle_outliers' && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Action</label>
                    <select
                      value={outlierAction}
                      onChange={(e) => setOutlierAction(e.target.value as 'clip' | 'remove')}
                      className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                    >
                      <option value="clip">Clip to IQR bounds</option>
                      <option value="remove">Remove outlier rows</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQueue((prev) => [...prev, buildCurrentStep()])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Step to Queue
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={previewMutation.isPending}
                  onClick={() => void handlePreview()}
                >
                  Preview Impact
                </Button>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional version note..."
                  className="h-9 w-56"
                />
                <Button
                  type="button"
                  size="sm"
                  loading={applyMutation.isPending}
                  onClick={() => void handleApply()}
                >
                  <Play className="h-3.5 w-3.5" />
                  Apply &amp; Save Version
                </Button>
              </div>

              {queue.length > 0 && (
                <div className="space-y-2 rounded-lg border border-border bg-surface-subtle p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">Queued Pipeline ({queue.length} steps)</span>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => setQueue([])}
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {queue.map((item, idx) => (
                      <Badge key={idx} variant="info" className="gap-1.5 py-1">
                        {idx + 1}. {item.type}
                        {item.column ? ` (${item.column})` : ''}
                        <button
                          type="button"
                          onClick={() => setQueue((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove step"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {preview && (
            <Card className="border-primary/30">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Dry-Run Preview</CardTitle>
                  <CardDescription>
                    Rows: {preview.audit.rowsBefore} → {preview.audit.rowsAfter} · Duplicates removed:{' '}
                    {preview.audit.duplicatesRemoved} · Cells modified: {preview.audit.cellsModified}
                  </CardDescription>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(null)}>
                  Dismiss
                </Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      {preview.headers.map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.sampleRows.slice(0, 10).map((row, idx) => (
                      <TableRow key={idx}>
                        {preview.headers.map((h) => (
                          <TableCell key={h} className="font-mono text-xs">
                            {row[h] === null || row[h] === undefined ? (
                              <span className="text-muted-foreground/60">null</span>
                            ) : (
                              String(row[h])
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" />
                  <CardTitle>Immutable Version History ({versions.length})</CardTitle>
                </div>
                <CardDescription>Every transformation creates a new version; rollback preserves full auditability.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {versions.map((ver) => (
                  <div
                    key={ver._id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle p-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="violet">v{ver.version}</Badge>
                        <Badge variant="outline">{ver.source}</Badge>
                        {ver.qualityScore !== null && (
                          <Badge variant="success">{ver.qualityScore.toFixed(1)}%</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {ver.rowCount} rows × {ver.columnCount} cols · {ver.note ?? new Date(ver.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {ver.version !== (activeDataset?.latestVersion ?? 1) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={rollbackMutation.isPending}
                        onClick={() => void handleRollback(ver.version)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Rollback
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <GitCompare className="h-4 w-4 text-primary" />
                  <CardTitle>Version Comparison Diff</CardTitle>
                </div>
                <CardDescription>Compare schema and row/cell differences between any two versions.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={versionA}
                    onChange={(e) => setVersionA(Number(e.target.value))}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                  >
                    {versions.map((v) => (
                      <option key={v.version} value={v.version}>v{v.version}</option>
                    ))}
                  </select>
                  <span className="text-xs text-muted-foreground">vs</span>
                  <select
                    value={versionB}
                    onChange={(e) => setVersionB(Number(e.target.value))}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                  >
                    {versions.map((v) => (
                      <option key={v.version} value={v.version}>v{v.version}</option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={versions.length < 2}
                    loading={compareMutation.isPending}
                    onClick={() => void handleCompare()}
                  >
                    Compare Versions
                  </Button>
                </div>

                {diff ? (
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-subtle p-3.5 text-xs">
                    <div>
                      <span className="text-muted-foreground">Rows Before → After</span>
                      <p className="font-mono text-sm font-semibold text-foreground">
                        {diff.rowsBefore} → {diff.rowsAfter}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Cells Modified</span>
                      <p className="font-mono text-sm font-semibold text-foreground">{diff.cellsModified}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Rows Added / Removed</span>
                      <p className="font-mono text-sm font-semibold text-foreground">
                        +{diff.rowsAdded} / -{diff.rowsRemoved}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Schema Changes</span>
                      <p className="font-mono text-sm font-semibold text-foreground">
                        +{diff.columnsAdded.length} / -{diff.columnsRemoved.length}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {versions.length < 2
                      ? 'Apply at least one cleaning step to generate a second version for comparison.'
                      : 'Select two versions and click Compare Versions.'}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </motion.div>
  );
}
