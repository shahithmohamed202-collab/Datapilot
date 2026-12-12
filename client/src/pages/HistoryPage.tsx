import { motion } from 'framer-motion';
import { History, RefreshCw } from 'lucide-react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useExecutions } from '@/features/pipeline/api/usePipeline';

export function HistoryPage() {
  const { data: executions = [], isLoading, refetch, isFetching } = useExecutions();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <PageHeader
        title="Execution History"
        description="Audit every cleaning and workflow execution with row counts, modified cells, and quality deltas."
        actions={
          <Button type="button" variant="outline" size="sm" loading={isFetching} onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Logs
          </Button>
        }
      />

      {!isLoading && executions.length === 0 ? (
        <EmptyState
          icon={<History className="h-4 w-4" />}
          title="No executions recorded yet"
          description="Run a cleaning pipeline or workflow to view version transitions and cell-level audit metrics."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Audit Trail ({executions.length})</CardTitle>
            <CardDescription>Persisted execution records across all datasets and workflows.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dataset / Workflow</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Rows</TableHead>
                  <TableHead>Cells Changed</TableHead>
                  <TableHead>Quality</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {executions.map((exec) => (
                  <TableRow key={exec._id}>
                    <TableCell>
                      <p className="font-medium text-foreground">{exec.datasetName}</p>
                      {exec.workflowName && (
                        <p className="text-[11px] text-muted-foreground">{exec.workflowName}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={exec.kind === 'workflow' ? 'violet' : 'cyan'}>{exec.kind}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      v{exec.fromVersion} → {exec.toVersion ? `v${exec.toVersion}` : '—'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {exec.audit ? `${exec.audit.rowsBefore} → ${exec.audit.rowsAfter}` : '—'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {exec.audit?.cellsModified ?? 0}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {exec.qualityBefore !== null && exec.qualityAfter !== null
                        ? `${exec.qualityBefore.toFixed(1)}% → ${exec.qualityAfter.toFixed(1)}%`
                        : exec.qualityAfter !== null
                          ? `${exec.qualityAfter.toFixed(1)}%`
                          : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={exec.status === 'succeeded' ? 'success' : 'destructive'}>
                        {exec.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(exec.createdAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
