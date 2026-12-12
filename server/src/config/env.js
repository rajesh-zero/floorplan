const DEV_SECRET_PATTERNS = [
  'replace_with',
  'change_me',
  'local_dev',
  'dev_secret',
  'default_secret',
  'secret_key',
  '123456',
];

export function parseBool(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') return defaultValue;
  return String(value).trim().toLowerCase() === 'true';
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const port = Number(env.PORT || 8080);
  const cookieSecure = parseBool(env.COOKIE_SECURE, nodeEnv === 'production');
  const allowRegistration = parseBool(env.ALLOW_REGISTRATION, true);
  const autoInitSchema = parseBool(env.AUTO_INIT_SCHEMA, true);
  const jwtSecret = env.JWT_SECRET || '';

  const config = {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: Number.isFinite(port) && port > 0 ? port : 8080,
    cookieSecure,
    cookieName: 'fd_session',
    allowRegistration,
    autoInitSchema,
    jwtSecret,
    db: {
      host: env.DB_HOST || '127.0.0.1',
      port: Number(env.DB_PORT || 3306),
      name: env.DB_NAME || 'floor_designer',
      user: env.DB_USER || 'floor_user',
      password: env.DB_PASSWORD || '',
    },
  };

  validateConfig(config);
  return config;
}

export function validateConfig(config) {
  if (!config.jwtSecret) {
    if (config.isProduction) {
      throw new Error('JWT_SECRET is required in production');
    }
    config.jwtSecret = 'dev-only-ephemeral-secret-not-for-production-use-32chars';
  }

  if (config.isProduction) {
    if (config.jwtSecret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters in production');
    }
    const lower = config.jwtSecret.toLowerCase();
    if (DEV_SECRET_PATTERNS.some((pattern) => lower.includes(pattern))) {
      throw new Error('JWT_SECRET cannot use a development or placeholder secret in production');
    }
  }
}
