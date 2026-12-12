import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';

interface ModulePlaceholderPageProps {
  title: string;
  subtitle: string;
  icon: ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  statusLabel?: string;
  details: string[];
}

export function ModulePlaceholderPage({
  title,
  subtitle,
  icon,
  emptyTitle,
  emptyDescription,
  statusLabel = 'Awaiting API Milestone',
  details,
}: ModulePlaceholderPageProps) {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={subtitle}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => navigate('/')}>
            View Live System Health
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        }
      />

      <EmptyState
        icon={icon}
        title={emptyTitle}
        description={emptyDescription}
        statusLabel={statusLabel}
        details={details}
      />
    </div>
  );
}
