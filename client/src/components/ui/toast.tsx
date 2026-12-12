import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import {
  ToastContext,
  type ToastInput,
  type ToastVariant,
} from '@/design-system/toast';
import { cn } from '@/lib/utils';

interface ToastItem extends ToastInput {
  id: string;
  variant: ToastVariant;
}

const VARIANT_ICONS: Record<ToastVariant, ReactNode> = {
  info: <Info className="h-4 w-4 text-primary" aria-hidden="true" />,
  success: <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />,
  warning: <TriangleAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />,
  error: <AlertCircle className="h-4 w-4 text-rose-400" aria-hidden="true" />,
};

const VARIANT_BORDERS: Record<ToastVariant, string> = {
  info: 'border-primary/30',
  success: 'border-emerald-500/30',
  warning: 'border-amber-500/30',
  error: 'border-rose-500/30',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ title, description, variant = 'info', durationMs = 4000 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        dismiss(id);
      }, durationMs);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              role="status"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-lg border bg-surface-elevated p-3.5 shadow-elevation-lg',
                VARIANT_BORDERS[toast.variant],
              )}
            >
              <span className="mt-0.5 shrink-0">{VARIANT_ICONS[toast.variant]}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
