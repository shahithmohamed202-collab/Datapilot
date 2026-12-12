import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import { getHealthReport } from '../services/health.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const getHealth = asyncHandler(async (_req: Request, res: Response) => {
  const report = getHealthReport();

  return sendSuccess(res, report, {
    statusCode: HTTP_STATUS.OK,
    message:
      report.status === 'ok'
        ? 'DataPilot API and database are healthy'
        : 'DataPilot API is running (database disconnected)',
  });
});
