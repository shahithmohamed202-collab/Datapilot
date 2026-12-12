import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface ErrorStateProps {
  title?: string;
  message: string;
  technicalDetails?: string;
  onRetry?: () => void;
  retrying?: boolean;
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  technicalDetails,
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  return (
    <Card className="border-destructive/40 bg-destructive/5">
      <CardHeader className="gap-1.5">
        <div className="flex items-center gap-2 text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <CardTitle className="text-rose-300">{title}</CardTitle>
        </div>
        <CardDescription className="text-rose-200/80">{message}</CardDescription>
      </CardHeader>
      {(technicalDetails || onRetry) && (
        <CardContent className="space-y-3">
          {technicalDetails && (
            <pre className="overflow-x-auto rounded-md border border-destructive/25 bg-background/70 p-3 font-mono text-xs text-muted-foreground">
              {technicalDetails}
            </pre>
          )}
          {onRetry && (
            <Button type="button" variant="outline" size="sm" onClick={onRetry} loading={retrying}>
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Request
            </Button>
          )}
        </CardContent>
      )}
    </Card>
  );
}
