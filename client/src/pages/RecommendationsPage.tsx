import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/design-system/toast';
import { useDatasets } from '@/features/datasets/api/useDatasets';
import {
  useApproveRecommendation,
  useDismissRecommendation,
  useGenerateRecommendations,
  useRecommendations,
} from '@/features/pipeline/api/usePipeline';

export function RecommendationsPage() {
  const { notify } = useToast();
  const { data: listData } = useDatasets({ limit: 50 });
  const datasets = useMemo(() => listData?.datasets ?? [], [listData?.datasets]);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!selectedId && datasets.length > 0) setSelectedId(datasets[0]?.id);
  }, [datasets, selectedId]);

  const { data: recommendations = [] } = useRecommendations(selectedId);
  const generateMutation = useGenerateRecommendations();
  const approveMutation = useApproveRecommendation();
  const dismissMutation = useDismissRecommendation();

  const pending = recommendations.filter((r) => r.status === 'pending');
  const applied = recommendations.filter((r) => r.status === 'applied');

  const handleGenerate = async () => {
    if (!selectedId) return;
    try {
      const res = await generateMutation.mutateAsync(selectedId);
      notify({
        title: 'Recommendations ready',
        description: `Generated ${res.data.recommendations.length} repair proposal(s).`,
        variant: 'success',
      });
    } catch (error) {
      notify({
        title: 'Generation failed',
        description: error instanceof Error ? error.message : 'Unable to generate recommendations',
        variant: 'error',
      });
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await approveMutation.mutateAsync(id);
      notify({ title: 'Recommendation applied as new version', variant: 'success' });
    } catch (error) {
      notify({
        title: 'Apply failed',
        description: error instanceof Error ? error.message : 'Unable to apply recommendation',
        variant: 'error',
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <PageHeader
        title="AI Recommendations"
        description="Deterministic repair proposals derived from dataset quality profiles, requiring explicit human approval."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select dataset for recommendations"
              value={selectedId ?? ''}
              onChange={(e) => setSelectedId(e.target.value || undefined)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            >
              <option value="">Select dataset...</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.displayName}</option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              disabled={!selectedId}
              loading={generateMutation.isPending}
              onClick={() => void handleGenerate()}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate Proposals
            </Button>
          </div>
        }
      />

      {datasets.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-4 w-4" />}
          title="No datasets uploaded"
          description="Upload a dataset to generate deterministic repair proposals."
          action={
            <Button asChild size="sm">
              <Link to="/datasets">Go to Datasets</Link>
            </Button>
          }
        />
      ) : pending.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-4 w-4" />}
          title="No pending repair proposals"
          description="Click Generate Proposals to analyze the selected dataset and surface actionable fixes."
          action={
            <Button type="button" size="sm" loading={generateMutation.isPending} onClick={() => void handleGenerate()}>
              <Sparkles className="h-3.5 w-3.5" />
              Generate Proposals
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {pending.map((rec) => (
            <Card key={rec._id}>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        rec.severity === 'high'
                          ? 'destructive'
                          : rec.severity === 'medium'
                            ? 'warning'
                            : 'info'
                      }
                    >
                      {rec.severity}
                    </Badge>
                    {rec.column && <Badge variant="violet">{rec.column}</Badge>}
                    <Badge variant="outline">{rec.affectedCount} affected</Badge>
                  </div>
                  <CardTitle className="text-base">{rec.title}</CardTitle>
                  <CardDescription>{rec.description}</CardDescription>
                  <code className="block rounded bg-surface-subtle px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
                    {JSON.stringify(rec.step)}
                  </code>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    loading={approveMutation.isPending}
                    onClick={() => void handleApprove(rec._id)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve &amp; Apply
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={dismissMutation.isPending}
                    onClick={() => void dismissMutation.mutateAsync(rec._id)}
                  >
                    <X className="h-3.5 w-3.5" />
                    Dismiss
                  </Button>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}

      {applied.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Applied Proposals ({applied.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {applied.map((rec) => (
              <div
                key={rec._id}
                className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs"
              >
                <span className="font-medium text-foreground">{rec.title}</span>
                <Badge variant="success">Applied</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
