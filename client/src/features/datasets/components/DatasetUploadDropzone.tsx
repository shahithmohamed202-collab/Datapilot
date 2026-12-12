import { useRef, useState, type DragEvent } from 'react';
import { FileSpreadsheet, UploadCloud, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/design-system/toast';
import { cn } from '@/lib/utils';
import { useUploadDataset } from '../api/useDatasets';

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx'];
const MAX_CLIENT_BYTES = 25 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatasetUploadDropzone({ onUploaded }: { onUploaded?: () => void }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { notify } = useToast();
  const uploadMutation = useUploadDataset();

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [progress, setProgress] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectFile = (file: File | null) => {
    setErrorMessage(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lowerName = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      setErrorMessage('Unsupported format. Please select a .csv or .xlsx file.');
      return;
    }

    if (file.size === 0) {
      setErrorMessage('Selected file is empty (0 bytes).');
      return;
    }

    if (file.size > MAX_CLIENT_BYTES) {
      setErrorMessage('File exceeds the 25 MB upload limit.');
      return;
    }

    setSelectedFile(file);
    if (!displayName.trim()) {
      setDisplayName(file.name);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    selectFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setErrorMessage(null);
    setProgress(0);

    try {
      const res = await uploadMutation.mutateAsync({
        file: selectedFile,
        displayName,
        onProgress: (pct) => setProgress(pct),
      });

      notify({
        title: 'Dataset uploaded & parsed',
        description: `${res.data.dataset.displayName} (${res.data.dataset.rowCount} rows × ${res.data.dataset.columnCount} cols)`,
        variant: 'success',
      });

      setSelectedFile(null);
      setDisplayName('');
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
      onUploaded?.();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Dataset upload failed';
      setErrorMessage(msg);
      setProgress(0);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload Dataset</CardTitle>
        <CardDescription>
          Drag and drop a UTF-8 <code>.csv</code> or <code>.xlsx</code> file (max 25 MB). Content
          signatures and column types are validated on upload.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Drop CSV or XLSX file here or press Enter to browse"
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            dragActive
              ? 'border-primary bg-primary/10'
              : 'border-border bg-surface-subtle hover:border-primary/50 hover:bg-accent/40',
          )}
        >
          <UploadCloud className="mb-2.5 h-7 w-7 text-primary" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">
            Drop your dataset here, or <span className="text-primary underline">browse files</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Supported: .csv, .xlsx · Private per-user storage</p>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx"
            className="hidden"
            onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
          />
        </div>

        {selectedFile && (
          <div className="space-y-3 rounded-md border border-border bg-surface-elevated p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-accent-cyan" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">{selectedFile.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatBytes(selectedFile.size)}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Clear selected file"
                disabled={uploadMutation.isPending}
                onClick={() => {
                  setSelectedFile(null);
                  setDisplayName('');
                  if (inputRef.current) inputRef.current.value = '';
                }}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dataset-display-name">Display Name</Label>
              <Input
                id="dataset-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={uploadMutation.isPending}
                placeholder="Customer Orders Q4"
              />
            </div>

            {uploadMutation.isPending && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{progress < 100 ? 'Uploading file...' : 'Parsing & inferring schema...'}</span>
                  <span className="font-mono">{progress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full bg-primary transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => void handleUpload()}
                loading={uploadMutation.isPending}
              >
                Upload &amp; Analyze Dataset
              </Button>
            </div>
          </div>
        )}

        {errorMessage && (
          <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {errorMessage}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
