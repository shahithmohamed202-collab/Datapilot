import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, BarChart3, CheckCircle2, Play, RefreshCw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SkeletonCard } from '@/components/ui/skeleton';
import { useToast } from '@/design-system/toast';
import { useDatasets } from '@/features/datasets/api/useDatasets';
import { useDatasetProfile, useRunDatasetProfile } from '@/features/pipeline/api/usePipeline';

export function ProfilingPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: listData, isLoading: loadingList } = useDatasets({ limit: 50 });
  const datasets = useMemo(() => listData?.datasets ?? [], [listData?.datasets]);

  const paramId = searchParams.get('datasetId') ?? undefined;
  const [selectedId, setSelectedId] = useState<string | undefined>(paramId);

  useEffect(() => {
    if (!selectedId && datasets.length > 0) {
      setSelectedId(datasets[0]?.id);
    }
  }, [datasets, selectedId]);

  const { data: profile, isLoading: loadingProfile, refetch, isFetching } = useDatasetProfile(selectedId);
  const runProfile = useRunDatasetProfile();

  const handleRunProfile = async () => {
    if (!selectedId) return;
    try {
      const res = await runProfile.mutateAsync(selectedId);
      notify({
        title: 'Profiling complete',
        description: `Quality score: ${res.data.profile.score.overall}% · ${res.data.profile.issues.length} issue(s) detected`,
        variant: 'success',
      });
    } catch (error) {
      notify({
        title: 'Profiling failed',
        description: error instanceof Error ? error.message : 'Unable to profile dataset',
        variant: 'error',
      });
    }
  };

  const chartData = profile
    ? [
        { metric: 'Completeness', value: profile.score.completeness },
        { metric: 'Uniqueness', value: profile.score.uniqueness },
        { metric: 'Validity', value: profile.score.validity },
        { metric: 'Consistency', value: profile.score.consistency },
      ]
    : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <PageHeader
        title="Data Profiling"
        description="Inspect column types, completeness, uniqueness, numeric distributions, and structural anomalies."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select dataset to profile"
              value={selectedId ?? ''}
              onChange={(e) => {
                const next = e.target.value || undefined;
                setSelectedId(next);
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedId}
              loading={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!selectedId}
              loading={runProfile.isPending}
              onClick={() => void handleRunProfile()}
            >
              <Play className="h-3.5 w-3.5" />
              Run Profiling
            </Button>
          </div>
        }
      />

      {loadingList || loadingProfile ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : datasets.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-4 w-4" />}
          title="No datasets uploaded yet"
          description="Upload a CSV or Excel dataset first to compute column statistics and data quality scores."
          action={
            <Button asChild size="sm">
              <Link to="/datasets">Go to Datasets</Link>
            </Button>
          }
        />
      ) : !profile ? (
        <EmptyState
          icon={<BarChart3 className="h-4 w-4" />}
          title="Dataset not profiled yet"
          description="Click Run Profiling to analyze every cell, compute quality scores, and surface actionable anomalies."
          action={
            <Button type="button" size="sm" loading={runProfile.isPending} onClick={() => void handleRunProfile()}>
              <Play className="h-3.5 w-3.5" />
              Run Profiling Now
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-primary/30 bg-gradient-to-br from-card to-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">Overall Quality Score</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-semibold tracking-tight text-foreground">
                  {profile.score.overall.toFixed(1)}%
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Version v{profile.version}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">Dimensions</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-2xl font-semibold">
                  {profile.rowCount.toLocaleString()} × {profile.columnCount}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Rows × Columns</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">Exact Duplicates</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-2xl font-semibold">{profile.duplicateRowCount}</p>
                <p className="mt-1 text-xs text-muted-foreground">Duplicate rows</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">Detected Issues</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-2xl font-semibold">{profile.issues.length}</p>
                <p className="mt-1 text-xs text-muted-foreground">Analyzed in {profile.durationMs}ms</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Quality Score Dimensions</CardTitle>
                <CardDescription>Weighted breakdown across completeness, uniqueness, validity, and consistency.</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="metric" stroke="#94a3b8" fontSize={12} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--popover))',
                        borderColor: 'hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="value" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Detected Anomalies &amp; Issues</CardTitle>
                  <CardDescription>Actionable findings ready for automated cleaning or AI recommendations.</CardDescription>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to={`/cleaning?datasetId=${selectedId}`}>Open Cleaning</Link>
                </Button>
              </CardHeader>
              <CardContent className="max-h-64 space-y-2.5 overflow-y-auto">
                {profile.issues.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    No data quality issues detected in this version.
                  </div>
                ) : (
                  profile.issues.map((issue) => (
                    <div
                      key={issue.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface-subtle p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={
                              issue.severity === 'high'
                                ? 'destructive'
                                : issue.severity === 'medium'
                                  ? 'warning'
                                  : 'info'
                            }
                          >
                            {issue.severity}
                          </Badge>
                          {issue.column && <Badge variant="outline">{issue.column}</Badge>}
                        </div>
                        <p className="text-xs font-medium text-foreground">{issue.description}</p>
                      </div>
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Column Statistics ({profile.columns.length})</CardTitle>
              <CardDescription>Per-column inferred types, null ratios, cardinality, and top observed values.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {profile.columns.map((col) => (
                <div
                  key={col.name}
                  className="space-y-2 rounded-lg border border-border bg-surface-subtle p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-foreground">{col.name}</span>
                    <Badge variant="violet">{col.inferredType}</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-xs text-muted-foreground">
                    <span>Nulls: {col.nullCount} ({col.nullPct}%)</span>
                    <span>Unique: {col.uniqueCount}</span>
                    {col.whitespaceCount > 0 && (
                      <span className="text-amber-400">Whitespace: {col.whitespaceCount}</span>
                    )}
                  </div>
                  {col.numericStats && (
                    <div className="rounded bg-background/60 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                      min {col.numericStats.min} · med {col.numericStats.median} · max {col.numericStats.max}
                    </div>
                  )}
                  {col.topValues.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {col.topValues.slice(0, 3).map((tv) => (
                        <span
                          key={tv.value}
                          className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground"
                        >
                          {tv.value} ({tv.count})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </motion.div>
  );
}
