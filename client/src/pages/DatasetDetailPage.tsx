import { useState } from 'react';
import { ArrowLeft, BarChart3, Download, Pencil, Trash2, Wand2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { downloadApiFile } from '@/lib/api-client';
import { ErrorState } from '@/components/feedback/ErrorState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SkeletonCard, SkeletonTable } from '@/components/ui/skeleton';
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
import {
  useDataset,
  useDeleteDataset,
  useRenameDataset,
} from '@/features/datasets/api/useDatasets';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatasetDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const { data: dataset, isLoading, isError, error, refetch, isFetching } = useDataset(id);
  const renameMutation = useRenameDataset();
  const deleteMutation = useDeleteDataset();

  const [renameOpen, setRenameOpen] = useState(false);
  const [nextName, setNextName] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <SkeletonTable rows={5} />
      </div>
    );
  }

  if (isError || !dataset) {
    return (
      <ErrorState
        title="Unable to load dataset"
        message={error instanceof Error ? error.message : 'Dataset not found'}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  const handleRename = async () => {
    if (!nextName.trim()) return;
    try {
      await renameMutation.mutateAsync({ id: dataset.id, displayName: nextName.trim() });
      notify({ title: 'Dataset renamed', variant: 'success' });
      setRenameOpen(false);
    } catch (err) {
      notify({
        title: 'Rename failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(dataset.id);
      notify({ title: 'Dataset deleted', variant: 'info' });
      navigate('/datasets', { replace: true });
    } catch (err) {
      notify({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={dataset.displayName}
        description={`Source file: ${dataset.originalFilename} · Uploaded ${new Date(dataset.createdAt).toLocaleString()}`}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/datasets">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Datasets
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to={`/profiling?datasetId=${dataset.id}`}>
                <BarChart3 className="h-3.5 w-3.5" />
                Profile
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to={`/cleaning?datasetId=${dataset.id}`}>
                <Wand2 className="h-3.5 w-3.5" />
                Clean
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void downloadApiFile(`/datasets/${dataset.id}/download?format=csv`, `${dataset.displayName}.csv`)
              }
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setNextName(dataset.displayName);
                setRenameOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Rename
            </Button>
            <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Format &amp; Size</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <span className="font-mono text-base font-semibold">
                {formatBytes(dataset.fileSize)}
              </span>
              <Badge variant={dataset.fileFormat === 'csv' ? 'cyan' : 'violet'}>
                {dataset.fileFormat.toUpperCase()}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Dimensions</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-base font-semibold">
              {dataset.rowCount.toLocaleString()} rows × {dataset.columnCount} cols
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Processing Status</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={dataset.processingStatus === 'ready' ? 'success' : 'warning'}>
              {dataset.processingStatus}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Quality Score</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-medium text-muted-foreground">
              {dataset.qualityScore !== null ? `${dataset.qualityScore}%` : 'Not profiled yet'}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Inferred Column Schema</CardTitle>
          <CardDescription>
            Normalized column identifiers, inferred data types, null counts, and observed samples.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Column</TableHead>
                <TableHead>Normalized Name</TableHead>
                <TableHead>Inferred Type</TableHead>
                <TableHead>Null Count</TableHead>
                <TableHead>Sample Values</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dataset.columns.map((col) => (
                <TableRow key={col.normalizedName}>
                  <TableCell className="font-medium">{col.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {col.normalizedName}
                  </TableCell>
                  <TableCell>
                    <Badge variant="info">{col.inferredType}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{col.nullCount}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {col.sampleValues.length > 0 ? col.sampleValues.join(', ') : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dataset Preview (First {dataset.previewRows.length} Rows)</CardTitle>
          <CardDescription>
            Bounded sample captured safely during streaming ingestion.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                {dataset.columns.map((col) => (
                  <TableHead key={col.normalizedName}>{col.name}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {dataset.previewRows.length === 0 ? (
                <TableEmpty colSpan={Math.max(1, dataset.columns.length)} message="No preview rows available." />
              ) : (
                dataset.previewRows.map((row, idx) => (
                  <TableRow key={idx}>
                    {dataset.columns.map((col) => {
                      const val = row[col.name];
                      return (
                        <TableCell key={col.normalizedName} className="font-mono text-xs">
                          {val === null || val === undefined || val === '' ? (
                            <span className="text-muted-foreground/60">null</span>
                          ) : (
                            String(val)
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Dataset</DialogTitle>
            <DialogDescription>Update the display name for this dataset.</DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="detail-rename-input">Display Name</Label>
            <Input
              id="detail-rename-input"
              value={nextName}
              onChange={(e) => setNextName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              loading={renameMutation.isPending}
              onClick={() => void handleRename()}
            >
              Save Name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete dataset?"
        description={`This permanently removes "${dataset.displayName}" and its stored file.`}
        confirmLabel="Delete Dataset"
        destructive
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
