import mongoose from 'mongoose';
import { env } from './env';

export type DatabaseReadyState = 'disconnected' | 'connected' | 'connecting' | 'disconnecting';

const READY_STATE_LABELS: Record<number, DatabaseReadyState> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;

export function redactMongoUri(uri: string): string {
  return uri.replace(/\/\/([^:@/]+):([^@/]+)@/, '//$1:***@');
}

export function describeDatabaseError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const parts: string[] = [error.message];
  const reason = (error as { reason?: { servers?: Map<string, { error?: Error }> } }).reason;
  if (reason?.servers) {
    const shards: string[] = [];
    for (const [host, desc] of reason.servers) {
      if (desc.error?.message) shards.push(`${host}: ${desc.error.message}`);
    }
    if (shards.length > 0) parts.push(`Shards: ${shards.join(' | ')}`);
  }
  const combined = parts.join(' ');
  if (/tlsv1 alert internal error|SSL alert number 80/i.test(combined)) {
    return `${combined} — Atlas terminated TLS (alert 80). Verify your current public IP is active in Atlas Network Access and the cluster is not paused.`;
  }
  if (/querySrv|ENOTFOUND|ETIMEOUT/i.test(combined)) {
    return `${combined} — DNS/SRV lookup failed for Atlas hostname.`;
  }
  return combined;
}

function attachListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('error', (err) => {
    console.error('[server] MongoDB connection error:', describeDatabaseError(err));
  });
  mongoose.connection.on('disconnected', () => {
    console.warn('[server] MongoDB disconnected');
  });
}

export function getDatabaseStatus(): {
  state: DatabaseReadyState;
  connected: boolean;
  host: string | null;
  name: string | null;
} {
  const { readyState, host, name } = mongoose.connection;
  const state = READY_STATE_LABELS[readyState] ?? 'disconnected';

  return {
    state,
    connected: readyState === 1,
    host: readyState === 1 ? (host ?? null) : null,
    name: readyState === 1 ? (name ?? null) : null,
  };
}

export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  attachListeners();
  try {
    return await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10_000,
      connectTimeoutMS: 10_000,
      socketTimeoutMS: 45_000,
      maxPoolSize: 10,
      retryWrites: true,
    });
  } catch (error) {
    throw new Error(describeDatabaseError(error), { cause: error });
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
