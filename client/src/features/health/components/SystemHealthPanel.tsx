import { Activity, Cpu, Database, RefreshCw, Server } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ErrorState } from '@/components/feedback/ErrorState';
import { StatusIndicator } from '@/components/feedback/StatusIndicator';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SkeletonCard } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useHealthCheck } from '../api/useHealthCheck';

export function SystemHealthPanel() {
  const { data, isLoading, isError, error, refetch, isFetching } = useHealthCheck();
  const health = data?.data;

  if (isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (isError || !health) {
    return (
      <ErrorState
        title="Backend API Unavailable"
        message="Could not reach the DataPilot Express server to fetch live health telemetry."
        technicalDetails={error instanceof Error ? error.message : 'Network error'}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  const capabilitiesList = [
    {
      name: 'CSV Parser (Papa Parse)',
      layer: 'server/src/services/dataProcessing/csvParser.service.ts',
      enabled: health.capabilities.csvParser,
    },
    {
      name: 'Excel Parser (ExcelJS)',
      layer: 'server/src/services/dataProcessing/excelParser.service.ts',
      enabled: health.capabilities.excelParser,
    },
    {
      name: 'Transformation Engine',
      layer: 'server/src/services/dataProcessing/transformation.service.ts',
      enabled: health.capabilities.transformations,
    },
    {
      name: 'Authentication Routes',
      layer: '/api/v1/auth/*',
      enabled: health.capabilities.authRoutesImplemented,
    },
    {
      name: 'Dataset Pipeline Routes',
      layer: '/api/v1/datasets/*',
      enabled: health.capabilities.datasetPipelineImplemented,
    },
  ];

  const implementedCount = capabilitiesList.filter((c) => c.enabled).length;
  const chartData = capabilitiesList.map((item) => ({
    module: item.name.split(' (')[0],
    readiness: item.enabled ? 1 : 0,
  }));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">API Service</CardTitle>
            <Server className="h-4 w-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-lg font-semibold text-foreground">{health.service}</p>
              <Badge variant="success">Online</Badge>
            </div>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              v{health.version} · {health.environment} · {health.uptimeSeconds}s uptime
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">MongoDB</CardTitle>
            <Database className="h-4 w-4 text-accent-cyan" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-lg font-semibold capitalize text-foreground">
                {health.database.state}
              </p>
              <Badge variant={health.database.connected ? 'success' : 'warning'}>
                {health.database.connected ? 'Connected' : 'Disconnected'}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Live Mongoose connection state
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Backend Capabilities
            </CardTitle>
            <Cpu className="h-4 w-4 text-accent-violet" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-lg font-semibold text-foreground">
                {implementedCount} / {capabilitiesList.length}
              </p>
              <Badge variant="violet">Foundation</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Active modules reported by API
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Module Readiness Registry</CardTitle>
              <CardDescription>
                Live server capability flags returned by <code>GET /api/v1/health</code>.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void refetch()}
              loading={isFetching}
            >
              <RefreshCw className="h-3 w-3" />
              Sync
            </Button>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Module</TableHead>
                  <TableHead>Target Surface</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {capabilitiesList.map((item) => (
                  <TableRow key={item.name}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.layer}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={item.enabled ? 'success' : 'outline'}>
                        {item.enabled ? 'Ready' : 'Pending'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
              Capability Distribution
            </CardTitle>
            <CardDescription>
              Implemented (1) vs. scheduled (0) platform capabilities.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="module"
                    tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={{ stroke: 'hsl(var(--border))' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 1]}
                    ticks={[0, 1]}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--accent) / 0.35)' }}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--popover))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: 'hsl(var(--popover-foreground))',
                    }}
                    formatter={(value) => (Number(value) === 1 ? 'Implemented' : 'Pending')}
                  />
                  <Bar dataKey="readiness" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <StatusIndicator
              label="Telemetry Source"
              state={health.database.connected ? 'healthy' : 'degraded'}
              detail={new Date(health.timestamp).toLocaleTimeString()}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
