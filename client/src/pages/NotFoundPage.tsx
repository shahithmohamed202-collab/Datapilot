import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h2 className="mt-1 text-2xl font-bold tracking-tight">Page not found</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The requested DataPilot route does not exist.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Return to Overview</Link>
      </Button>
    </div>
  );
}
