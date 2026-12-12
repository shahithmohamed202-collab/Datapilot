import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  statusLabel?: string;
  details?: string[];
  action?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  statusLabel = 'Ready',
  details = [],
  action,
}: EmptyStateProps) {
  return (
    <Card variant="subtle" className="border-dashed">
      <CardHeader className="gap-2">
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface-elevated text-primary">
            {icon}
          </div>
          <Badge variant={statusLabel === 'Ready' ? 'info' : 'warning'}>{statusLabel}</Badge>
        </div>
        <CardTitle className="pt-1 text-base">{title}</CardTitle>
        <CardDescription className="max-w-2xl text-sm">{description}</CardDescription>
      </CardHeader>
      {(details.length > 0 || action) && (
        <CardContent className="space-y-4">
          {details.length > 0 && (
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              {details.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
          {action && <div>{action}</div>}
        </CardContent>
      )}
    </Card>
  );
}
