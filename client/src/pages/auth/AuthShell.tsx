import type { ReactNode } from 'react';
import { DataPilotLogo } from '@/components/layout/Sidebar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface AuthShellProps {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({ title, description, children, footer }: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="mb-6">
        <DataPilotLogo />
      </div>
      <Card variant="elevated" className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-lg">{title}</CardTitle>
          <CardDescription className="text-sm">{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {children}
          {footer && <div className="border-t border-border pt-4 text-xs text-muted-foreground">{footer}</div>}
        </CardContent>
      </Card>
    </div>
  );
}
