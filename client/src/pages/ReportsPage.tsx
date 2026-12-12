import { motion } from 'framer-motion';
import { Download, FileBarChart2 } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/design-system/toast';
import { useReportsOverview } from '@/features/pipeline/api/usePipeline';
import { downloadApiFile } from '@/lib/api-client';

export function ReportsPage() {
  const { notify } = useToast();
  const { data: overview } = useReportsOverview();

  const handleDownload = async (path: string, filename: string) => {
    try {
      await downloadApiFile(path, filename);
      notify({ title: `Downloaded ${filename}`, variant: 'success' });
    } catch (error) {
      notify({
        title: 'Export failed',
        description: error instanceof Error ? error.message : 'Unable to export file',
        variant: 'error',
      });
    }
  };

  const chartData = (overview?.datasets ?? []).slice(0, 8).map((d) => ({
    name: d.displayName.slice(0, 14),
    quality: d.qualityScore ?? 0,
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <PageHeader
        title="Reports"
        description="Download reproducible PDF quality summaries and export cleaned CSV, XLSX, or JSON datasets."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => void handleDownload('/reports/summary.pdf', 'datapilot-summary.pdf')}
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF Summary
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Datasets</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold">{overview?.summary.totalDatasets ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Total Rows Stored</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold">
              {(overview?.summary.totalRows ?? 0).toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Average Quality</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold">
              {overview?.summary.avgQuality !== null && overview?.summary.avgQuality !== undefined
                ? `${overview.summary.avgQuality}%`
                : '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Cells Repaired</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold">
              {(overview?.summary.cellsModified ?? 0).toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileBarChart2 className="h-4 w-4 text-primary" />
              <CardTitle>Quality Score Across Datasets</CardTitle>
            </div>
            <CardDescription>Latest profiled or cleaned quality score per dataset.</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--popover))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="quality" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Dataset Exports</CardTitle>
          <CardDescription>Export the latest immutable version of any dataset in CSV, Excel, or JSON format.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dataset</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Rows × Cols</TableHead>
                <TableHead>Quality</TableHead>
                <TableHead className="text-right">Export</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(overview?.datasets ?? []).length === 0 ? (
                <TableEmpty colSpan={5} message="Upload a dataset to enable exports." />
              ) : (
                (overview?.datasets ?? []).map((ds) => (
                  <TableRow key={ds.id}>
                    <TableCell className="font-medium text-foreground">{ds.displayName}</TableCell>
                    <TableCell>
                      <Badge variant="violet">v{ds.latestVersion}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {ds.rowCount.toLocaleString()} × {ds.columnCount}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {ds.qualityScore !== null ? `${ds.qualityScore.toFixed(1)}%` : 'Unprofiled'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void handleDownload(`/datasets/${ds.id}/download?format=csv`, `${ds.displayName}.csv`)
                          }
                        >
                          CSV
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void handleDownload(`/datasets/${ds.id}/download?format=xlsx`, `${ds.displayName}.xlsx`)
                          }
                        >
                          XLSX
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void handleDownload(`/datasets/${ds.id}/download?format=json`, `${ds.displayName}.json`)
                          }
                        >
                          JSON
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </motion.div>
  );
}
