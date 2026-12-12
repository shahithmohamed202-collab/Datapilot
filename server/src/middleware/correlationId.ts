import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

export const correlationIdMiddleware: RequestHandler = (req, res, next) => {
  const incoming = req.headers['x-correlation-id'];
  const correlationId =
    typeof incoming === 'string' && incoming.trim().length > 0 && incoming.length <= 128
      ? incoming.trim()
      : crypto.randomUUID();

  req.correlationId = correlationId;
  res.locals.correlationId = correlationId;
  res.setHeader('X-Correlation-Id', correlationId);
  next();
};
