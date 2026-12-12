import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, GitBranch, Play, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/design-system/toast';
import { useDatasets } from '@/features/datasets/api/useDatasets';
import {
  useDeleteWorkflow,
  useRunWorkflow,
  useSaveWorkflow,
  useWorkflows,
} from '@/features/pipeline/api/usePipeline';
import type { WorkflowDto } from '@/types/api';

const PALETTE = [
  { type: 'dataset_input', label: 'Dataset Input', category: 'Source' },
  { type: 'profiling', label: 'Profile Quality', category: 'Quality' },
  { type: 'trim_whitespace', label: 'Trim Whitespace', category: 'Clean' },
  { type: 'normalize_nulls', label: 'Normalize Nulls', category: 'Clean' },
  { type: 'deduplicate_rows', label: 'Deduplicate Rows', category: 'Clean' },
  { type: 'snake_case_headers', label: 'Snake Case Headers', category: 'Transform' },
  { type: 'drop_empty_columns', label: 'Drop Empty Columns', category: 'Clean' },
];

interface PipelineNode {
  id: string;
  type: string;
  label: string;
  config: Record<string, unknown>;
}

const DEFAULT_NODES: PipelineNode[] = [
  { id: 'in', type: 'dataset_input', label: 'Dataset Input', config: {} },
  { id: 'trim', type: 'trim_whitespace', label: 'Trim Whitespace', config: {} },
  { id: 'dedupe', type: 'deduplicate_rows', label: 'Deduplicate Rows', config: {} },
];

export function WorkflowsPage() {
  const { notify } = useToast();
  const { data: listData } = useDatasets({ limit: 50 });
  const datasets = useMemo(() => listData?.datasets ?? [], [listData?.datasets]);
  const { data: workflows = [] } = useWorkflows();
  const saveMutation = useSaveWorkflow();
  const deleteMutation = useDeleteWorkflow();
  const runMutation = useRunWorkflow();

  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [activeWorkflowId, setActiveWorkflowId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('Standard Cleaning Pipeline');
  const [nodes, setNodes] = useState<PipelineNode[]>(DEFAULT_NODES);

  useEffect(() => {
    if (!selectedDatasetId && datasets.length > 0) setSelectedDatasetId(datasets[0]!.id);
  }, [datasets, selectedDatasetId]);

  const addNode = (type: string, label: string) => {
    const id = `${type}_${Date.now().toString(36)}`;
    setNodes((prev) => [...prev, { id, type, label, config: {} }]);
  };

  const removeNode = (id: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== id));
  };

  const moveNode = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= nodes.length) return;
    setNodes((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      if (item) copy.splice(target, 0, item);
      return copy;
    });
  };

  const loadWorkflow = (wf: WorkflowDto) => {
    setActiveWorkflowId(wf._id);
    setName(wf.name);
    setNodes(
      wf.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        label: PALETTE.find((p) => p.type === n.type)?.label ?? n.type,
        config: n.config ?? {},
      })),
    );
  };

  const resetPipeline = () => {
    setActiveWorkflowId(undefined);
    setName('Standard Cleaning Pipeline');
    setNodes(DEFAULT_NODES);
  };

  const handleSave = async (andRun: boolean) => {
    if (!name.trim() || nodes.length === 0) return;
    try {
      const edges = nodes.slice(0, -1).map((n, idx) => ({
        id: `e-${n.id}-${nodes[idx + 1]!.id}`,
        source: n.id,
        target: nodes[idx + 1]!.id,
      }));
      const saved = await saveMutation.mutateAsync({
        id: activeWorkflowId,
        name: name.trim(),
        nodes: nodes.map((n, idx) => ({
          id: n.id,
          type: n.type,
          position: { x: 40 + idx * 200, y: 120 },
          config: n.config,
        })),
        edges,
      });
      setActiveWorkflowId(saved.data.workflow._id);

      if (andRun && selectedDatasetId) {
        const res = await runMutation.mutateAsync({
          workflowId: saved.data.workflow._id,
          datasetId: selectedDatasetId,
        });
        notify({
          title: 'Workflow executed',
          description: `Saved dataset version v${res.data.version}`,
          variant: 'success',
        });
      } else {
        notify({ title: 'Workflow saved', variant: 'success' });
      }
    } catch (error) {
      notify({
        title: 'Workflow action failed',
        description: error instanceof Error ? error.message : 'Unable to save or run workflow',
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
        title="Workflow Builder"
        description="Compose, persist, and execute visual multi-step cleaning pipelines on your datasets."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Workflow name"
              className="h-9 w-52"
            />
            <select
              aria-label="Target dataset"
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            >
              <option value="">Target dataset...</option>
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>{d.displayName}</option>
              ))}
            </select>
            <Button type="button" variant="outline" size="sm" onClick={resetPipeline}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={saveMutation.isPending}
              onClick={() => void handleSave(false)}
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!selectedDatasetId || nodes.length === 0}
              loading={saveMutation.isPending || runMutation.isPending}
              onClick={() => void handleSave(true)}
            >
              <Play className="h-3.5 w-3.5" />
              Save &amp; Run
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Node Palette</CardTitle>
            <CardDescription className="text-xs">Click a node to append it to the DAG.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {PALETTE.map((item) => (
              <Button
                key={item.type}
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-between text-xs"
                onClick={() => addNode(item.type, item.label)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-3 w-3 text-primary" />
                  {item.label}
                </span>
                <span className="text-[10px] text-muted-foreground">{item.category}</span>
              </Button>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.08),transparent_55%)]">
          <CardHeader>
            <CardTitle className="text-sm">Pipeline Graph ({nodes.length} steps)</CardTitle>
            <CardDescription>Directed acyclic execution sequence from input to transformed output.</CardDescription>
          </CardHeader>
          <CardContent>
            {nodes.length === 0 ? (
              <p className="py-12 text-center text-xs text-muted-foreground">
                Add nodes from the palette to build a workflow graph.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {nodes.map((node, idx) => (
                  <div key={node.id} className="flex items-center gap-3">
                    <motion.div
                      layout
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="w-52 rounded-xl border border-border bg-surface-elevated p-3 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="violet">Step {idx + 1}</Badge>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveNode(idx, -1)}
                            disabled={idx === 0}
                            className="rounded px-1 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30"
                            aria-label="Move step left"
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            onClick={() => moveNode(idx, 1)}
                            disabled={idx === nodes.length - 1}
                            className="rounded px-1 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30"
                            aria-label="Move step right"
                          >
                            →
                          </button>
                          <button
                            type="button"
                            onClick={() => removeNode(node.id)}
                            className="rounded p-0.5 text-rose-400 hover:bg-rose-500/10"
                            aria-label={`Remove ${node.label}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-foreground">{node.label}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{node.type}</p>
                    </motion.div>
                    {idx < nodes.length - 1 && <ArrowRight className="h-4 w-4 shrink-0 text-primary" />}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-primary" />
            <CardTitle>Saved Workflows ({workflows.length})</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {workflows.length === 0 ? (
            <p className="text-xs text-muted-foreground">No saved workflows yet. Click Save to persist this pipeline.</p>
          ) : (
            workflows.map((wf) => (
              <div
                key={wf._id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">{wf.name}</span>
                  <Badge variant="outline">{wf.nodes.length} nodes</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => loadWorkflow(wf)}>
                    Load
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void deleteMutation.mutateAsync(wf._id)}
                    aria-label={`Delete ${wf.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
