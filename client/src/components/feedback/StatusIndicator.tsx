import { Activity } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatusIndicatorProps {
  label: string;
  state: 'healthy' | 'degraded' | 'offline' | 'loading';
  detail?: string;
}

const DOT_STYLES: Record<StatusIndicatorProps['state'], string> = {
  healthy: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  offline: 'bg-rose-500',
  loading: 'bg-slate-400 animate-pulse',
};

export function StatusIndicator({ label, state, detail }: StatusIndicatorProps) {
  return (
    <div className="flex items-center justify-between rounded-md border bg-background px-3 py-2">
      <div className="flex items-center gap-2.5">
        <span className={cn('h-2.5 w-2.5 rounded-full', DOT_STYLES[state])} aria-hidden="true" />
        <span className="text-sm font-medium text-foreground">{label}</span>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Activity className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{detail ?? state}</span>
      </div>
    </div>
  );
}
