import type { AuthTokenPayload } from './auth.types';

declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
      user?: AuthTokenPayload;
    }
  }
}

export {};
