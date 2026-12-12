import { getDatabaseStatus, type DatabaseReadyState } from '../config/database';
import { env } from '../config/env';

export interface HealthReport {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: {
    state: DatabaseReadyState;
    connected: boolean;
  };
  capabilities: {
    csvParser: boolean;
    excelParser: boolean;
    transformations: boolean;
    authRoutesImplemented: boolean;
    datasetPipelineImplemented: boolean;
  };
}

export function getHealthReport(): HealthReport {
  const db = getDatabaseStatus();

  return {
    status: db.connected ? 'ok' : 'degraded',
    service: 'datapilot-api',
    version: '0.1.0',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      state: db.state,
      connected: db.connected,
    },
    capabilities: {
      csvParser: true,
      excelParser: true,
      transformations: true,
      authRoutesImplemented: true,
      datasetPipelineImplemented: true,
    },
  };
}
