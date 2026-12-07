import 'dotenv/config';

for (const name of ['DATABASE_URL', 'JWT_SECRET']) {
  if (!process.env[name]) {
    throw new Error(`Не задана переменная окружения ${name}. Создайте файл .env по образцу .env.example`);
  }
}
if (process.env.JWT_SECRET.length < 16) {
  throw new Error('JWT_SECRET должен содержать не менее 16 символов');
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  authRateLimit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 50,
};
