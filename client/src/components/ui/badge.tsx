import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 transition-colors',
  {
    variants: {
      variant: {
        default: 'border-primary/25 bg-primary/15 text-primary',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        outline: 'border-border bg-transparent text-muted-foreground',
        info: 'border-sky-500/25 bg-sky-500/15 text-sky-400',
        success: 'border-emerald-500/25 bg-emerald-500/15 text-emerald-400',
        warning: 'border-amber-500/25 bg-amber-500/15 text-amber-400',
        destructive: 'border-rose-500/25 bg-rose-500/15 text-rose-400',
        violet: 'border-violet-500/25 bg-violet-500/15 text-violet-400',
        cyan: 'border-cyan-500/25 bg-cyan-500/15 text-cyan-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
