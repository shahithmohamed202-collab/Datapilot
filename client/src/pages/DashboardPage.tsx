import { useState } from 'react';
import { ArrowRight, Database, Palette, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { useToast } from '@/design-system/toast';
import { DESIGN_TOKENS } from '@/design-system/tokens';
import { useHealthCheck } from '@/features/health/api/useHealthCheck';
import { SystemHealthPanel } from '@/features/health/components/SystemHealthPanel';
import { useReportsOverview } from '@/features/pipeline/api/usePipeline';

export function DashboardPage() {
  const { refetch, isFetching } = useHealthCheck();
  const { data: overview } = useReportsOverview();
  const { notify } = useToast();
  const [tokensDrawerOpen, setTokensDrawerOpen] = useState(false);

  const handleRefresh = async () => {
    const result = await refetch();
    if (result.isSuccess) {
      notify({
        title: 'Health telemetry updated',
        description: `API status: ${result.data.data.status} · DB: ${result.data.data.database.state}`,
        variant: result.data.data.database.connected ? 'success' : 'warning',
      });
    } else {
      notify({
        title: 'Health check failed',
        description: 'Ensure the Express API server is running on port 5000.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Monitor live Express API health, MongoDB connectivity, and backend module readiness."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTokensDrawerOpen(true)}
            >
              <Palette className="h-3.5 w-3.5" />
              Design Tokens
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => void handleRefresh()}
              loading={isFetching}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Health
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-primary/20 bg-gradient-to-br from-card to-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Workspace Datasets</CardTitle>
          </CardHeader>
          <CardContent className="flex items-end justify-between">
            <span className="font-mono text-2xl font-semibold">{overview?.summary?.totalDatasets ?? 0}</span>
            <Link to="/datasets" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Rows Ingested</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="font-mono text-2xl font-semibold">
              {(overview?.summary?.totalRows ?? 0).toLocaleString()}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Average Quality</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="font-mono text-2xl font-semibold">
              {overview?.summary?.avgQuality !== null && overview?.summary?.avgQuality !== undefined
                ? `${overview.summary.avgQuality}%`
                : '—'}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Pipeline Runs</CardTitle>
          </CardHeader>
          <CardContent className="flex items-end justify-between">
            <span className="font-mono text-2xl font-semibold">{overview?.summary?.totalExecutions ?? 0}</span>
            <Link to="/history" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              History <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <Link to="/datasets">
            <Database className="h-3.5 w-3.5" />
            Upload Dataset
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/cleaning">
            <Wand2 className="h-3.5 w-3.5" />
            Cleaning Studio
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/recommendations">
            <Sparkles className="h-3.5 w-3.5" />
            AI Proposals
          </Link>
        </Button>
      </div>

      <SystemHealthPanel />

      <Drawer open={tokensDrawerOpen} onOpenChange={setTokensDrawerOpen}>
        <DrawerContent side="right">
          <DrawerHeader>
            <DrawerTitle>DataPilot Design System Tokens</DrawerTitle>
            <DrawerDescription>
              Dark-first navy/charcoal surfaces, restrained accents, and spacing scale.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
            <section className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-muted-foreground">
                Dark Surface Tokens
              </p>
              <div className="space-y-1.5">
                {Object.entries(DESIGN_TOKENS.colors.dark).map(([name, hex]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2"
                  >
                    <span className="font-medium text-foreground">{name}</span>
                    <span className="flex items-center gap-2 font-mono text-muted-foreground">
                      <span
                        className="h-3.5 w-3.5 rounded-xs border border-border"
                        style={{ backgroundColor: hex }}
                      />
                      {hex}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-muted-foreground">
                Restrained Accents
              </p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="default">Electric Blue #3B82F6</Badge>
                <Badge variant="violet">Violet #8B5CF6</Badge>
                <Badge variant="cyan">Cyan #06B6D4</Badge>
              </div>
            </section>

            <section className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-muted-foreground">
                Responsive Breakpoints
              </p>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(DESIGN_TOKENS.breakpoints).map(([bp, value]) => (
                  <div
                    key={bp}
                    className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-1.5 font-mono"
                  >
                    <span className="text-foreground">{bp}</span>
                    <span className="text-muted-foreground">{value}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
