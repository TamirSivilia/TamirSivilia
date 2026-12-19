// Runtime configuration, read once from the environment.
// Every value has a safe development default; production refuses to start without the essentials.

const env = process.env;

function int(name: string, fallback: number): number {
  const v = env[name];
  if (v === undefined || v === '') return fallback;
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) throw new Error(`${name} must be an integer`);
  return n;
}

export const config = {
  appName: env.APP_NAME ?? 'Ramplight',
  env: env.NODE_ENV ?? 'development',
  get isProd() {
    return this.env === 'production';
  },
  port: int('PORT', 3000),
  host: env.HOST ?? '0.0.0.0',
  baseUrl: (env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  databasePath: env.DATABASE_PATH ?? 'data/ramplight.db',
  // Secret used for HMAC of non-session tokens. Must be long and random in production.
  appSecret: env.APP_SECRET ?? 'dev-only-insecure-secret-change-me',
  supportEmail: env.SUPPORT_EMAIL ?? 'support@example.com',
  mailFrom: env.MAIL_FROM ?? 'Ramplight <reports@example.com>',
  resendApiKey: env.RESEND_API_KEY ?? '',

  stripe: {
    secretKey: env.STRIPE_SECRET_KEY ?? '',
    webhookSecret: env.STRIPE_WEBHOOK_SECRET ?? '',
    prices: {
      freelancer: env.STRIPE_PRICE_FREELANCER ?? '',
      agency: env.STRIPE_PRICE_AGENCY ?? '',
      studio: env.STRIPE_PRICE_STUDIO ?? '',
      freelancer_yearly: env.STRIPE_PRICE_FREELANCER_YEARLY ?? '',
      agency_yearly: env.STRIPE_PRICE_AGENCY_YEARLY ?? '',
      studio_yearly: env.STRIPE_PRICE_STUDIO_YEARLY ?? '',
    } as Record<string, string>,
  },

  scanner: {
    // Only for local development and tests: lets the scanner reach localhost fixtures.
    allowPrivateNetworks: env.SCANNER_ALLOW_PRIVATE === '1',
    chromiumPath: env.CHROMIUM_PATH || undefined,
    pageTimeoutMs: int('SCAN_PAGE_TIMEOUT_MS', 25_000),
    maxPagesHardCap: int('SCAN_MAX_PAGES', 500),
    maxResourceBytes: int('SCAN_MAX_RESOURCE_BYTES', 8 * 1024 * 1024),
    maxPageBytes: int('SCAN_MAX_PAGE_BYTES', 40 * 1024 * 1024),
    userAgent:
      env.SCAN_USER_AGENT ??
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 RamplightBot/0.1',
  },

  // In-process worker: one process serves HTTP and runs scans. Set RUN_WORKER=0 to split them.
  runWorker: env.RUN_WORKER !== '0',
  workerConcurrency: int('WORKER_CONCURRENCY', 1),
  freeScansPerHour: int('FREE_SCANS_PER_HOUR', 5),
};

export function assertProductionConfig(): void {
  if (!config.isProd) return;
  const problems: string[] = [];
  if (config.appSecret.length < 32 || config.appSecret.startsWith('dev-only')) problems.push('APP_SECRET (>=32 random chars)');
  if (!config.baseUrl.startsWith('https://')) problems.push('BASE_URL must be https');
  if (config.scanner.allowPrivateNetworks) problems.push('SCANNER_ALLOW_PRIVATE must not be set in production');
  if (problems.length) throw new Error(`Refusing to start, fix configuration: ${problems.join(', ')}`);
}

export const billingEnabled = () => Boolean(config.stripe.secretKey);
