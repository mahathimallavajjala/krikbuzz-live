import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';

// Load local configuration relative to this source file, not process.cwd().
// Render/Vercel platform variables remain the source of truth and are never overridden.
const backendEnvPath = path.resolve(__dirname, '../../.env');
const rootEnvPath = path.resolve(__dirname, '../../../.env');
dotenv.config({ path: backendEnvPath, override: false });
dotenv.config({ path: rootEnvPath, override: false });

const nodeEnv = process.env.NODE_ENV || 'development';

if (nodeEnv === 'test' && !process.env.TEST_DATABASE_URL?.trim()) {
  throw new Error(
    'Missing required test environment variable: TEST_DATABASE_URL. Configure a separate test PostgreSQL database URL before running Jest.'
  );
}

const databaseUrl =
  (nodeEnv === 'test'
    ? process.env.TEST_DATABASE_URL
    : process.env.DATABASE_URL) || '';

if (nodeEnv === 'production') {
  if (!databaseUrl) {
    throw new Error(
      'Missing required production environment variable: DATABASE_URL. Set it in Render to the Supabase Session Pooler PostgreSQL connection string.'
    );
  }

  const missingNonDatabase = ['JWT_SECRET', 'FRONTEND_URL'].filter(
    (key) => !process.env[key]?.trim()
  );
  if (missingNonDatabase.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missingNonDatabase.join(', ')}`
    );
  }

  if (/localhost|127\.0\.0\.1|\[?::1\]?/i.test(databaseUrl)) {
    throw new Error(
      'Invalid production DATABASE_URL: localhost PostgreSQL is not allowed. Set DATABASE_URL in Render to the Supabase Session Pooler connection string.'
    );
  }
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  databaseUrl,
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  simulatorIntervalMs: Number(process.env.SIMULATOR_INTERVAL_MS || 3000),
  simulatorAutoStart: process.env.SIMULATOR_AUTO_START !== 'false',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live',
  adminPassword: process.env.ADMIN_PASSWORD || 'ChangeMe123!',
  adminName: process.env.ADMIN_NAME || 'Match Admin'
};
