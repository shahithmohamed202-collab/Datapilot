import { env } from './env';

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'DataPilot API',
    version: '0.1.0',
    description:
      'AI-Powered Data Quality & Workflow Automation Platform REST API (Authentication, User Management, Dataset Ingestion, and Health Telemetry).',
  },
  servers: [
    {
      url: env.API_PREFIX,
      description: 'Versioned DataPilot API',
    },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: env.ACCESS_COOKIE_NAME,
      },
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Get live API and MongoDB readiness telemetry',
        responses: { '200': { description: 'Health status payload' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register a new user account and issue HttpOnly session cookies',
        responses: {
          '201': { description: 'User registered' },
          '409': { description: 'Email already registered' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Sign in with email and password',
        responses: {
          '200': { description: 'Authenticated' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh token cookie and issue new access token',
        responses: { '200': { description: 'Session refreshed' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Revoke refresh token and clear session cookies',
        responses: { '200': { description: 'Signed out' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Authentication'],
        summary: 'Request a single-use password reset token',
        responses: { '200': { description: 'Safe generic acknowledgment' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Authentication'],
        summary: 'Reset password using single-use expiring token',
        responses: { '200': { description: 'Password reset' } },
      },
    },
    '/auth/verify-email': {
      post: {
        tags: ['Authentication'],
        summary: 'Verify user email with single-use token',
        responses: { '200': { description: 'Email verified' } },
      },
    },
    '/users/me': {
      get: {
        tags: ['Users'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Get authenticated user profile',
        responses: { '200': { description: 'User profile' } },
      },
      patch: {
        tags: ['Users'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Update user name and profile metadata',
        responses: { '200': { description: 'Profile updated' } },
      },
      delete: {
        tags: ['Users'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Delete user account and owned datasets',
        responses: { '200': { description: 'Account deleted' } },
      },
    },
    '/users/me/password': {
      patch: {
        tags: ['Users'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Change current user password',
        responses: { '200': { description: 'Password updated' } },
      },
    },
    '/datasets': {
      post: {
        tags: ['Datasets'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Upload, validate, stream-parse, and store a CSV or XLSX dataset',
        responses: { '201': { description: 'Dataset uploaded and processed' } },
      },
      get: {
        tags: ['Datasets'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'List, search, and filter datasets owned by the current user',
        responses: { '200': { description: 'Paginated dataset list' } },
      },
    },
    '/datasets/{id}': {
      get: {
        tags: ['Datasets'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Get dataset metadata, inferred columns, and preview rows',
        responses: { '200': { description: 'Dataset details' } },
      },
      patch: {
        tags: ['Datasets'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Rename owned dataset',
        responses: { '200': { description: 'Dataset renamed' } },
      },
      delete: {
        tags: ['Datasets'],
        security: [{ cookieAuth: [] }, { bearerAuth: [] }],
        summary: 'Delete owned dataset and remove private file',
        responses: { '200': { description: 'Dataset deleted' } },
      },
    },
  },
} as const;
