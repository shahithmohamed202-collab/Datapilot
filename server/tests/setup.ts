import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.PORT = '5055';
process.env.API_PREFIX = '/api/v1';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/datapilot_test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-only-refresh-secret-key-minimum-32-characters';
process.env.ACCESS_COOKIE_NAME = 'datapilot_access';
process.env.REFRESH_COOKIE_NAME = 'datapilot_refresh';
process.env.COOKIE_SECURE = 'false';
process.env.STORAGE_LOCAL_DIR = path.resolve(process.cwd(), 'storage', 'test-private');
process.env.MAX_UPLOAD_SIZE_MB = '1';
process.env.MAX_DATASET_ROWS = '500';
process.env.MAX_DATASET_COLUMNS = '50';
