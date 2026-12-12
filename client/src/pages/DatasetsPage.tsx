import { useState } from 'react';
import { Database, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { SkeletonTable } from '@/components/ui/skeleton';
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
  useDatasets,
  useDeleteDataset,
  useRenameDataset,
  type DatasetListFilters,
} from '@/features/datasets/api/useDatasets';
import { DatasetUploadDropzone } from '@/features/datasets/components/DatasetUploadDropzone';
import type { SafeDatasetDto } from '@/types/api';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatasetsPage() {
  const { notify } = useToast();
  const [showUpload, setShowUpload] = useState(false);
  const [search, setSearch] = useState('');
  const [format, setFormat] = useState<DatasetListFilters['format']>('all');
  const [status, setStatus] = useState<DatasetListFilters['status']>('all');
  const [sort, setSort] = useState<DatasetListFilters['sort']>('newest');

  const [renamingDataset, setRenamingDataset] = useState<SafeDatasetDto | null>(null);
  const [nextDisplayName, setNextDisplayName] = useState('');
  const [deletingDataset, setDeletingDataset] = useState<SafeDatasetDto | null>(null);

  const filters: DatasetListFilters = {
    search: search.trim() || undefined,
    format,
    status,
    sort,
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useDatasets(filters);
  const renameMutation = useRenameDataset();
  const deleteMutation = useDeleteDataset();

  const datasets = data?.datasets ?? [];

  const handleRenameSubmit = async () => {
    if (!renamingDataset || !nextDisplayName.trim()) return;
    try {
      await renameMutation.mutateAsync({
        id: renamingDataset.id,
        displayName: nextDisplayName.trim(),
      });
      notify({ title: 'Dataset renamed', variant: 'success' });
      setRenamingDataset(null);
    } catch (err) {
      notify({
        title: 'Failed to rename dataset',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingDataset) return;
    try {
      await deleteMutation.mutateAsync(deletingDataset.id);
      notify({ title: 'Dataset deleted', variant: 'info' });
    } catch (err) {
      notify({
        title: 'Failed to delete dataset',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Datasets"
        description="Upload CSV or XLSX files, inspect inferred column schemas, and manage private dataset storage."
        actions={
          <Button type="button" size="sm" onClick={() => setShowUpload((prev) => !prev)}>
            <Plus className="h-3.5 w-3.5" />
            {showUpload ? 'Hide Uploader' : 'Upload Dataset'}
          </Button>
        }
      />

      {showUpload && <DatasetUploadDropzone onUploaded={() => setShowUpload(false)} />}

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              placeholder="Search datasets by name..."
              leftIcon={<Search className="h-3.5 w-3.5" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search datasets"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter by file format"
              value={format}
              onChange={(e) => setFormat(e.target.value as DatasetListFilters['format'])}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All formats</option>
              <option value="csv">CSV</option>
              <option value="xlsx">XLSX</option>
            </select>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value as DatasetListFilters['status'])}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All statuses</option>
              <option value="ready">Ready</option>
              <option value="processing">Processing</option>
              <option value="failed">Failed</option>
            </select>

            <select
              aria-label="Sort datasets"
              value={sort}
              onChange={(e) => setSort(e.target.value as DatasetListFilters['sort'])}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name (A-Z)</option>
              <option value="size">Largest size</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <SkeletonTable rows={4} />
      ) : isError ? (
        <ErrorState
          title="Unable to load datasets"
          message={error instanceof Error ? error.message : 'Failed to fetch datasets'}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : datasets.length === 0 && !search && format === 'all' && status === 'all' ? (
        <EmptyState
          icon={<Database className="h-4 w-4" />}
          title="No datasets uploaded yet"
          description="Upload a CSV or XLSX dataset to inspect schema types, row counts, and bounded previews."
          statusLabel="Empty Workspace"
          action={
            <Button type="button" size="sm" onClick={() => setShowUpload(true)}>
              <Plus className="h-3.5 w-3.5" />
              Upload First Dataset
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Dataset</TableHead>
              <TableHead>Format</TableHead>
              <TableHead>Dimensions</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {datasets.length === 0 ? (
              <TableEmpty colSpan={7} message="No datasets match the active filters." />
            ) : (
              datasets.map((dataset) => (
                <TableRow key={dataset.id}>
                  <TableCell>
                    <Link
                      to={`/datasets/${dataset.id}`}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {dataset.displayName}
                    </Link>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {dataset.originalFilename}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant={dataset.fileFormat === 'csv' ? 'cyan' : 'violet'}>
                      {dataset.fileFormat.toUpperCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {dataset.rowCount.toLocaleString()} × {dataset.columnCount}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {formatBytes(dataset.fileSize)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        dataset.processingStatus === 'ready'
                          ? 'success'
                          : dataset.processingStatus === 'failed'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      {dataset.processingStatus}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(dataset.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button asChild variant="ghost" size="icon-sm" aria-label="View dataset">
                        <Link to={`/datasets/${dataset.id}`}>
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Rename ${dataset.displayName}`}
                        onClick={() => {
                          setRenamingDataset(dataset);
                          setNextDisplayName(dataset.displayName);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${dataset.displayName}`}
                        onClick={() => setDeletingDataset(dataset)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      <Dialog
        open={Boolean(renamingDataset)}
        onOpenChange={(open) => {
          if (!open) setRenamingDataset(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Dataset</DialogTitle>
            <DialogDescription>
              Update the display name for &ldquo;{renamingDataset?.originalFilename}&rdquo;.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="rename-dataset-input">Display Name</Label>
            <Input
              id="rename-dataset-input"
              value={nextDisplayName}
              onChange={(e) => setNextDisplayName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setRenamingDataset(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              loading={renameMutation.isPending}
              disabled={!nextDisplayName.trim()}
              onClick={() => void handleRenameSubmit()}
            >
              Save Name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingDataset)}
        onOpenChange={(open) => {
          if (!open) setDeletingDataset(null);
        }}
        title="Delete dataset?"
        description={`This permanently removes "${deletingDataset?.displayName}" and deletes its stored source file.`}
        confirmLabel="Delete Dataset"
        destructive
        onConfirm={() => void handleDeleteConfirm()}
      />
    </div>
  );
}
