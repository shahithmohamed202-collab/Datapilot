import type { RequestHandler } from 'express';
import { logger } from '../utils/logger';

export const requestLoggerMiddleware: RequestHandler = (req, res, next) => {
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
    logger.info('HTTP request completed', {
      correlationId: req.correlationId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      userId: req.user?.sub ?? null,
    });
  });

  next();
};
