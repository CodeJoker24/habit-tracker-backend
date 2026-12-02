import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

const required = (name, value) => {
  if (!value && isProduction) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? '';
};

const parseOrigins = (value) =>
  String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const isLoopback = (origin) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

const configuredOrigins = parseOrigins(process.env.CLIENT_URL || 'http://localhost:5173');
const developmentOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];

export const allowedOrigins = [
  ...new Set(
    isProduction
      ? configuredOrigins.filter((origin) => !isLoopback(origin))
      : [...configuredOrigins, ...developmentOrigins],
  ),
];

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientUrl: allowedOrigins[0] || configuredOrigins[0] || '',
  supabase: {
    url: required('SUPABASE_URL', process.env.SUPABASE_URL),
    anonKey: required('SUPABASE_ANON_KEY', process.env.SUPABASE_ANON_KEY),
  },
  database: {
    url: required('DATABASE_URL', process.env.DATABASE_URL),
    directUrl: process.env.DIRECT_DATABASE_URL || '',
  },
  redisUrl: process.env.REDIS_URL || '',
  rateLimit: {
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX) || 100,
    userWindowMs: Number(process.env.RATE_LIMIT_USER_WINDOW_MS) || 60 * 1000,
    userMax: Number(process.env.RATE_LIMIT_USER_MAX) || 120,
  },
  logLevel: process.env.LOG_LEVEL || 'info',
};
