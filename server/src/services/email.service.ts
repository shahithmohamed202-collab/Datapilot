import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface OutboundEmailRecord {
  to: string;
  subject: string;
  kind: 'email_verification' | 'password_reset';
  token: string;
  sentAt: string;
}

const testOutbox: OutboundEmailRecord[] = [];

export const emailService = {
  async sendVerificationEmail(to: string, token: string): Promise<void> {
    if (env.NODE_ENV === 'test') {
      testOutbox.push({
        to,
        subject: 'Verify your DataPilot account',
        kind: 'email_verification',
        token,
        sentAt: new Date().toISOString(),
      });
      return;
    }

    logger.info('Dispatched email verification message', {
      recipient: to,
      kind: 'email_verification',
      verifyUrlPreview:
        env.NODE_ENV === 'development'
          ? `${env.CLIENT_ORIGIN}/verify-email?token=${token}`
          : '[redacted]',
    });
  },

  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    if (env.NODE_ENV === 'test') {
      testOutbox.push({
        to,
        subject: 'Reset your DataPilot password',
        kind: 'password_reset',
        token,
        sentAt: new Date().toISOString(),
      });
      return;
    }

    logger.info('Dispatched password reset message', {
      recipient: to,
      kind: 'password_reset',
      resetUrlPreview:
        env.NODE_ENV === 'development'
          ? `${env.CLIENT_ORIGIN}/reset-password?token=${token}`
          : '[redacted]',
    });
  },

  getTestOutbox(): OutboundEmailRecord[] {
    return [...testOutbox];
  },

  clearTestOutbox(): void {
    testOutbox.length = 0;
  },
};
