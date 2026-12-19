import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { checkCsrf, createSession, destroyAllSessions, destroySession, loadSession, requireUser, safeNext } from './auth.ts';
import { createCheckoutSession, createPortalSession, handleStripeEvent, verifyStripeSignature } from './billing.ts';
import { billingEnabled, config } from './config.ts';
import { all, logEvent, one, run } from './db.ts';
import type { EventRow, Finding, Issue, Scan, ScanPage, Site, User } from './db.ts';
import { safeColor, safeUrl } from './html.ts';
import { activeScanForSite, enqueueScan } from './jobs.ts';
import { sendMail } from './mailer.ts';
import { BlockedError, assertScannableUrl } from './netguard.ts';
import { PAID_PLANS, isPlanId, planFor } from './plans.ts';
import { hashPassword, normalizeEmail, randomToken, sha256, validatePassword, verifyPassword } from './security.ts';
import { buildStatement, isLang } from './statement.ts';
import type { Conformance, StatementInput } from './statement.ts';
import { billingPage, dashboardPage, scanPage, settingsPage, shareReportPage, shareStatementPage, sitePage, statementForm } from './views/app.ts';
import type { SiteRow } from './views/app.ts';
import type { PageCtx } from './views/layout.ts';
import { forgotPage, freeScanPage, landingPage, legalPage, loginPage, messagePage, pricingPage, resetPage, scanForm, signupPage } from './views/public.ts';
import { layout } from './views/layout.ts';
import { html } from './html.ts';

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

type Body = Record<string, string | undefined>;
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' https: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
].join('; ');

function ctxOf(req: FastifyRequest, extra: Partial<PageCtx> = {}): PageCtx {
  return { title: '', csrf: req.csrf, user: req.user, ...extra };
}

function sendPage(reply: FastifyReply, body: string, status = 200) {
  return reply.code(status).type('text/html; charset=utf-8').send(body);
}

/** Normalises user input like "clientsite.com" into an absolute URL and checks it is scannable. */
export function cleanSiteUrl(input: string): string {
  let v = input.trim();
  if (!v) throw new BlockedError('Enter a website address.');
  if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:\/\//i.test(v) && !/^[\w.-]+:\d+/.test(v)) {
    throw new BlockedError('Only http and https addresses can be scanned.');
  }
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  const u = assertScannableUrl(v, { allowPrivate: config.scanner.allowPrivateNetworks });
  u.hash = '';
  return u.toString();
}

function siteRows(userId: number, kind: 'client' | 'prospect'): SiteRow[] {
  return all<SiteRow>(
    `SELECT s.*,
       (SELECT score FROM scans WHERE site_id = s.id AND status = 'done' ORDER BY id DESC LIMIT 1) AS last_score,
       (SELECT finished_at FROM scans WHERE site_id = s.id AND status = 'done' ORDER BY id DESC LIMIT 1) AS last_scan_at,
       (SELECT COUNT(*) FROM issues WHERE site_id = s.id AND status = 'open') AS open_issues
     FROM sites s WHERE s.user_id = ? AND s.kind = ? ORDER BY s.created_at DESC, s.id DESC`,
    userId,
    kind,
  );
}

function ownedSite(req: FastifyRequest, user: User): Site | undefined {
  const id = Number((req.params as { id: string }).id);
  return Number.isInteger(id) ? one<Site>('SELECT * FROM sites WHERE id = ? AND user_id = ?', id, user.id) : undefined;
}

function latestDoneScan(siteId: number): Scan | undefined {
  return one<Scan>(`SELECT * FROM scans WHERE site_id = ? AND status = 'done' ORDER BY id DESC LIMIT 1`, siteId);
}

function scanDetails(scanId: number): { findings: Finding[]; pages: ScanPage[] } {
  return {
    findings: all<Finding>(
      `SELECT * FROM findings WHERE scan_id = ? ORDER BY CASE impact WHEN 'critical' THEN 0 WHEN 'serious' THEN 1 WHEN 'moderate' THEN 2 ELSE 3 END, node_count DESC`,
      scanId,
    ),
    pages: all<ScanPage>('SELECT * FROM scan_pages WHERE scan_id = ? ORDER BY id', scanId),
  };
}

function prospectsThisMonth(userId: number): number {
  return one<{ n: number }>(`SELECT COUNT(*) AS n FROM sites WHERE user_id = ? AND kind = 'prospect' AND created_at >= datetime('now', 'start of month')`, userId)!.n;
}

const today = () => new Date().toISOString().slice(0, 10);

function statementInputFor(site: Site, owner: User, saved: Partial<StatementInput>, lang?: string): StatementInput {
  const latest = latestDoneScan(site.id);
  const openRules = all<{ rule_id: string }>(`SELECT rule_id FROM issues WHERE site_id = ? AND status = 'open'`, site.id).map((r) => r.rule_id);
  return {
    lang: isLang(lang) ? lang : isLang(saved.lang) ? saved.lang : 'en',
    orgName: saved.orgName ?? site.name,
    siteUrl: saved.siteUrl ?? site.url,
    serviceDescription: saved.serviceDescription ?? '',
    contactEmail: saved.contactEmail ?? '',
    contactPhone: saved.contactPhone ?? '',
    responseDays: saved.responseDays ?? 5,
    conformance: saved.conformance ?? 'partial',
    limitations: openRules,
    extraLimitations: saved.extraLimitations ?? '',
    authority: saved.authority ?? '',
    preparedOn: saved.preparedOn ?? today(),
    lastTested: latest?.finished_at?.slice(0, 10) ?? today(),
  };
  void owner;
}

async function sendVerification(user: { id: number; email: string }, welcome: boolean): Promise<void> {
  const token = randomToken(32);
  run(`INSERT INTO email_tokens (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+3 days'))`, sha256(token), user.id);
  const link = `${config.baseUrl}/verify?token=${token}`;
  await sendMail({
    to: user.email,
    subject: welcome ? `Welcome to ${config.appName}: confirm your email` : 'Confirm your email address',
    text: welcome
      ? `Your account is ready. Confirm your email so we can send scan alerts and prospect notifications:\n${link}\n\nThe fastest first win: add the client site you maintain most often, then send its report link to the client.\n${config.baseUrl}/app\n`
      : `Confirm your email address for ${config.appName}:\n${link}\n`,
  });
}

const BOT_UA = /bot|crawl|spider|preview|slack|facebookexternalhit|whatsapp|telegram|discord|linkedin|skype|curl|wget|python|headless|monitor|scan/i;

/** Counts real views of a share link and tells the agency the first time a prospect opens it each day. */
export async function recordShareView(req: FastifyRequest, site: Site, owner: User): Promise<void> {
  if (req.user?.id === owner.id) return; // the agency looking at its own link
  if (BOT_UA.test(String(req.headers['user-agent'] ?? ''))) return; // link unfurlers and scanners
  run(`UPDATE sites SET share_views = share_views + 1, last_viewed_at = datetime('now') WHERE id = ?`, site.id);
  const claim = run(
    `UPDATE sites SET last_view_notified_at = datetime('now')
     WHERE id = ? AND kind = 'prospect' AND (last_view_notified_at IS NULL OR last_view_notified_at < datetime('now', '-1 day'))`,
    site.id,
  );
  if (claim.changes === 0) return;
  logEvent(site.id, owner.id, 'report_viewed', 'The prospect opened the report.');
  if (!owner.email_verified) return; // never email an address nobody has confirmed
  await sendMail({
    to: owner.email,
    subject: `${site.name} just opened your accessibility report`,
    text: `Someone opened the report link for ${site.name} (${site.url}).\n\nA good moment for a short follow-up. Your draft email and the report are here:\n${config.baseUrl}/app/sites/${site.id}\n\nViews are approximate: link previews and bots are ignored, forwarded links count.`,
  }).catch((err) => req.log.error(err));
}

function csvCell(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // stop formula injection in spreadsheets
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.env === 'test' ? false : { level: config.isProd ? 'info' : 'warn' },
    bodyLimit: 256 * 1024,
    trustProxy: process.env.TRUST_PROXY === '1',
  });

  await app.register(cookie);
  await app.register(formbody);
  await app.register(rateLimit, { global: false });
  await app.register(fastifyStatic, { root: PUBLIC_DIR, prefix: '/static/', maxAge: config.isProd ? '7d' : 0, decorateReply: false });

  app.decorateRequest('user', null);
  app.decorateRequest('csrf', '');
  app.addHook('onRequest', loadSession);
  app.addHook('preHandler', async (req, reply) => {
    if (req.method === 'POST' && !req.url.startsWith('/webhooks/') && !checkCsrf(req)) {
      return sendPage(reply, messagePage(ctxOf(req), 'Form expired', 'Please go back, reload the page and try again.').body, 403);
    }
  });
  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('content-security-policy', CSP);
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'strict-origin-when-cross-origin');
    reply.header('permissions-policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
    reply.header('cross-origin-opener-policy', 'same-origin');
    if (config.isProd) reply.header('strict-transport-security', 'max-age=31536000; includeSubDomains');
    if (req.url.startsWith('/app') || req.url.startsWith('/login') || req.url.startsWith('/signup') || req.url.startsWith('/reset')) reply.header('cache-control', 'no-store');
    return payload;
  });
  app.setNotFoundHandler((req, reply) => {
    const m = messagePage(ctxOf(req), 'Page not found', 'That page does not exist, or you do not have access to it.', 404);
    return sendPage(reply, m.body, m.status);
  });
  app.setErrorHandler((err: { statusCode?: number }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    if (status === 500) req.log.error(err);
    const text = status === 429 ? 'Too many requests. Wait a little and try again.' : status === 500 ? 'Something went wrong on our side. It has been logged.' : 'That request could not be handled.';
    const m = messagePage(ctxOf(req), status === 429 ? 'Slow down' : 'Error', text, status);
    return sendPage(reply, m.body, m.status);
  });

  // ---- Public --------------------------------------------------------------
  app.get('/healthz', async () => ({ ok: true }));
  app.get('/robots.txt', (_req, reply) => reply.type('text/plain').send('User-agent: *\nDisallow: /app\nDisallow: /r/\nDisallow: /scan/\n'));
  app.get('/', async (req, reply) => sendPage(reply, landingPage(ctxOf(req))));
  app.get('/pricing', async (req, reply) => sendPage(reply, pricingPage(ctxOf(req), (req.query as Body).interval === 'year' ? 'year' : 'month')));
  app.get('/legal/:which', async (req, reply) => {
    const which = (req.params as { which: string }).which;
    if (which !== 'privacy' && which !== 'terms' && which !== 'accessibility') return reply.callNotFound();
    return sendPage(reply, legalPage(ctxOf(req), which));
  });

  app.post('/scan', { config: { rateLimit: { max: config.freeScansPerHour, timeWindow: '1 hour' } } }, async (req, reply) => {
    const body = req.body as Body;
    let url: string;
    try {
      url = cleanSiteUrl(str(body.url, 2000));
    } catch (err) {
      const msg = err instanceof BlockedError ? err.message : 'That address could not be read.';
      return sendPage(reply, layout(ctxOf(req, { title: 'Free scan' }), html`<div class="wrap app-main"><h1>Free accessibility scan</h1>${scanForm(req.csrf, str(body.url, 2000), msg)}</div>`), 400);
    }
    const scan = enqueueScan({ kind: 'free', url, maxPages: 1, trigger: 'free', ip: req.ip, userId: req.user?.id ?? null });
    return reply.redirect(`/scan/${scan.public_token}`, 303);
  });

  app.get('/scan/:token', async (req, reply) => {
    const scan = one<Scan>(`SELECT * FROM scans WHERE public_token = ? AND kind = 'free'`, (req.params as { token: string }).token);
    if (!scan) return reply.callNotFound();
    const d = scanDetails(scan.id);
    return sendPage(reply, freeScanPage(ctxOf(req), scan, d.findings, d.pages));
  });

  app.get('/api/scan-status/:token', async (req, reply) => {
    const scan = one<Scan>('SELECT status, pages_scanned, pages_total, score FROM scans WHERE public_token = ?', (req.params as { token: string }).token);
    if (!scan) return reply.code(404).send({ error: 'not found' });
    reply.header('cache-control', 'no-store');
    return { status: scan.status, pagesScanned: scan.pages_scanned, pagesTotal: scan.pages_total, score: scan.score };
  });

  // ---- White-label share pages ----------------------------------------------
  const sharedSite = (req: FastifyRequest) => {
    const token = (req.params as { token: string }).token;
    const site = one<Site>('SELECT * FROM sites WHERE share_token = ?', token);
    const owner = site && one<User>('SELECT * FROM users WHERE id = ?', site.user_id);
    return site && owner ? { site, owner } : null;
  };
  app.get('/r/:token', async (req, reply) => {
    const s = sharedSite(req);
    if (!s) return reply.callNotFound();
    await recordShareView(req, s.site, s.owner);
    const scan = latestDoneScan(s.site.id);
    const d = scan ? scanDetails(scan.id) : { findings: [], pages: [] };
    return sendPage(reply, shareReportPage(ctxOf(req, { user: null }), s.owner, s.site, scan, d.findings, d.pages));
  });
  app.get('/r/:token/brand.css', async (req, reply) => {
    const s = sharedSite(req);
    const color = s && planFor(s.owner).whiteLabel ? safeColor(s.owner.brand_color) : '#111418';
    return reply.type('text/css').header('cache-control', 'max-age=300').send(`:root{--brand:${color}}`);
  });
  app.get('/r/:token/statement', async (req, reply) => {
    const s = sharedSite(req);
    if (!s || !s.site.statement_json) return reply.callNotFound();
    const input = statementInputFor(s.site, s.owner, JSON.parse(s.site.statement_json), (req.query as Body).lang);
    return sendPage(reply, shareStatementPage(ctxOf(req, { user: null }), buildStatement(input)));
  });

  // ---- Auth ----------------------------------------------------------------
  app.get('/signup', async (req, reply) => (req.user ? reply.redirect('/app', 303) : sendPage(reply, signupPage(ctxOf(req)))));
  app.post('/signup', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const body = req.body as Body;
    const email = normalizeEmail(body.email);
    const name = str(body.name, 120);
    const pwError = validatePassword(body.password);
    if (!email) return sendPage(reply, signupPage(ctxOf(req), { email: str(body.email), name, error: 'Enter a valid email address.' }), 400);
    if (pwError) return sendPage(reply, signupPage(ctxOf(req), { email, name, error: pwError }), 400);
    if (one('SELECT 1 FROM users WHERE email = ?', email)) {
      return sendPage(reply, signupPage(ctxOf(req), { email, name, error: 'An account with that email already exists. Sign in instead, or reset your password.' }), 400);
    }
    const hash = await hashPassword(body.password!);
    const { lastInsertRowid } = run('INSERT INTO users (email, password_hash, name, brand_name) VALUES (?, ?, ?, ?)', email, hash, name, name);
    createSession(reply, lastInsertRowid);
    await sendVerification({ id: lastInsertRowid, email }, true).catch((err) => req.log.error(err));
    return reply.redirect('/app', 303);
  });

  app.get('/login', async (req, reply) => (req.user ? reply.redirect('/app', 303) : sendPage(reply, loginPage(ctxOf(req), { next: str((req.query as Body).next) }))));
  app.post('/login', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const body = req.body as Body;
    const email = normalizeEmail(body.email);
    const user = email ? one<User>('SELECT * FROM users WHERE email = ?', email) : undefined;
    // Always run a hash comparison so response time does not reveal whether the account exists.
    const ok = await verifyPassword(str(body.password, 200), user?.password_hash ?? 'scrypt$32768$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
    if (!user || !ok) return sendPage(reply, loginPage(ctxOf(req), { email: str(body.email), error: 'Email or password is not correct.', next: str(body.next) }), 401);
    createSession(reply, user.id);
    return reply.redirect(safeNext(body.next), 303);
  });

  app.post('/logout', async (req, reply) => {
    destroySession(req, reply);
    return reply.redirect('/', 303);
  });

  app.get('/forgot', async (req, reply) => sendPage(reply, forgotPage(ctxOf(req))));
  app.post('/forgot', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req, reply) => {
    const email = normalizeEmail((req.body as Body).email);
    const user = email ? one<User>('SELECT * FROM users WHERE email = ?', email) : undefined;
    if (user) {
      const token = randomToken(32);
      run(`INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+1 hour'))`, sha256(token), user.id);
      await sendMail({ to: user.email, subject: 'Reset your password', text: `Use this link within one hour to choose a new password:\n${config.baseUrl}/reset?token=${token}\n\nIf you did not ask for this, ignore this email.` }).catch((err) => req.log.error(err));
    }
    return sendPage(reply, forgotPage(ctxOf(req), true));
  });
  app.get('/reset', async (req, reply) => sendPage(reply, resetPage(ctxOf(req), str((req.query as Body).token, 100))));
  app.post('/reset', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const body = req.body as Body;
    const token = str(body.token, 100);
    const row = one<{ user_id: number }>(`SELECT user_id FROM password_resets WHERE token_hash = ? AND used = 0 AND expires_at > datetime('now')`, sha256(token));
    if (!row) return sendPage(reply, resetPage(ctxOf(req), token, 'This link has expired or was already used. Ask for a new one.'), 400);
    const pwError = validatePassword(body.password);
    if (pwError) return sendPage(reply, resetPage(ctxOf(req), token, pwError), 400);
    run('UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(body.password!), row.user_id);
    run('UPDATE password_resets SET used = 1 WHERE user_id = ?', row.user_id);
    destroyAllSessions(row.user_id);
    createSession(reply, row.user_id);
    return reply.redirect('/app', 303);
  });

  app.get('/verify', async (req, reply) => {
    const token = str((req.query as Body).token, 100);
    const row = one<{ user_id: number }>(`SELECT user_id FROM email_tokens WHERE token_hash = ? AND expires_at > datetime('now')`, sha256(token));
    if (!row) return sendPage(reply, messagePage(ctxOf(req), 'Link expired', 'This confirmation link has expired or was already used. Sign in and ask for a new one from the dashboard.', 400).body, 400);
    run('UPDATE users SET email_verified = 1 WHERE id = ?', row.user_id);
    run('DELETE FROM email_tokens WHERE user_id = ?', row.user_id);
    return reply.redirect(req.user ? '/app?verified=1' : '/login', 303);
  });

  app.post('/app/verify/resend', { config: { rateLimit: { max: 3, timeWindow: '1 hour' } } }, async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    if (!user.email_verified) await sendVerification(user, false).catch((err) => req.log.error(err));
    return reply.redirect('/app?resent=1', 303);
  });

  // ---- Agency app ------------------------------------------------------------
  app.get('/app', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const hasScan = Boolean(one(`SELECT 1 FROM scans WHERE user_id = ? AND kind = 'site' AND status = 'done'`, user.id));
    const q = req.query as Body;
    const flash = q.verified ? { kind: 'good' as const, text: 'Email confirmed. Alerts are on.' } : q.resent ? { kind: 'info' as const, text: 'We sent a new confirmation link.' } : null;
    return sendPage(reply, dashboardPage({ ...ctxOf(req), user, flash }, { clients: siteRows(user.id, 'client'), prospects: siteRows(user.id, 'prospect'), prospectsThisMonth: prospectsThisMonth(user.id), hasScan }));
  });

  app.post('/app/sites', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const body = req.body as Body;
    const kind = body.kind === 'prospect' ? 'prospect' : 'client';
    const plan = planFor(user);
    const flashBack = (text: string) => {
      const hasScan = Boolean(one(`SELECT 1 FROM scans WHERE user_id = ? AND kind = 'site' AND status = 'done'`, user.id));
      return sendPage(reply, dashboardPage({ ...ctxOf(req), user, flash: { kind: 'bad', text } }, { clients: siteRows(user.id, 'client'), prospects: siteRows(user.id, 'prospect'), prospectsThisMonth: prospectsThisMonth(user.id), hasScan }), 400);
    };
    let url: string;
    try {
      url = cleanSiteUrl(str(body.url, 2000));
    } catch (err) {
      return flashBack(err instanceof BlockedError ? err.message : 'That address could not be read.');
    }
    const name = str(body.name, 120) || new URL(url).hostname;
    if (kind === 'client') {
      const n = one<{ n: number }>(`SELECT COUNT(*) AS n FROM sites WHERE user_id = ? AND kind = 'client'`, user.id)!.n;
      if (n >= plan.clientSites) return flashBack(`Your ${plan.name} plan includes ${plan.clientSites} client site${plan.clientSites === 1 ? '' : 's'}. Upgrade on the Plan page to add more.`);
    } else if (prospectsThisMonth(user.id) >= plan.prospectsPerMonth) {
      return flashBack(`You have used this month’s ${plan.prospectsPerMonth} prospect reports. Upgrade for more.`);
    }
    const { lastInsertRowid: siteId } = run('INSERT INTO sites (user_id, kind, name, url, share_token) VALUES (?, ?, ?, ?, ?)', user.id, kind, name, url, randomToken(18));
    logEvent(siteId, user.id, 'site_added', `${kind === 'client' ? 'Client site' : 'Prospect'} added: ${url}`);
    enqueueScan({ kind: 'site', url, siteId, userId: user.id, maxPages: plan.pagesPerScan, trigger: 'onboarding' });
    return reply.redirect(`/app/sites/${siteId}`, 303);
  });

  app.get('/app/sites/:id', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const site = ownedSite(req, user);
    if (!site) return reply.callNotFound();
    const latest = latestDoneScan(site.id);
    const details = latest ? scanDetails(latest.id) : { findings: [], pages: [] };
    const issues = new Map(all<Issue>('SELECT * FROM issues WHERE site_id = ?', site.id).map((i) => [i.rule_id, i]));
    return sendPage(
      reply,
      sitePage({ ...ctxOf(req), user }, {
        site,
        latest,
        active: activeScanForSite(site.id),
        ...details,
        issues,
        history: all<Scan>('SELECT * FROM scans WHERE site_id = ? ORDER BY id DESC LIMIT 20', site.id),
        events: all<EventRow>('SELECT * FROM events WHERE site_id = ? ORDER BY id DESC LIMIT 40', site.id),
      }),
    );
  });

  app.post('/app/sites/:id/scan', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const site = ownedSite(req, user);
    if (!site) return reply.callNotFound();
    if (!activeScanForSite(site.id)) enqueueScan({ kind: 'site', url: site.url, siteId: site.id, userId: user.id, maxPages: planFor(user).pagesPerScan, trigger: 'manual' });
    return reply.redirect(`/app/sites/${site.id}`, 303);
  });

  app.post('/app/sites/:id/monitor', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const site = ownedSite(req, user);
    if (!site || site.kind !== 'client') return reply.callNotFound();
    const monitor = (req.body as Body).monitor;
    if (monitor !== 'off' && monitor !== 'weekly' && monitor !== 'daily') return reply.code(400).send('Bad request');
    if (!planFor(user).monitoring.includes(monitor)) return reply.redirect('/app/billing', 303);
    const next = monitor === 'off' ? null : monitor === 'daily' ? '+1 day' : '+7 days';
    run(`UPDATE sites SET monitor = ?, next_scan_at = CASE WHEN ? IS NULL THEN NULL ELSE datetime('now', ?) END WHERE id = ?`, monitor, next, next, site.id);
    logEvent(site.id, user.id, 'monitor', `Monitoring set to ${monitor}.`);
    return reply.redirect(`/app/sites/${site.id}`, 303);
  });

  app.post('/app/sites/:id/delete', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const site = ownedSite(req, user);
    if (!site) return reply.callNotFound();
    run('DELETE FROM sites WHERE id = ?', site.id);
    return reply.redirect('/app', 303);
  });

  app.get('/app/sites/:id/evidence.csv', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const site = ownedSite(req, user);
    if (!site) return reply.callNotFound();
    const rows = all<EventRow>('SELECT * FROM events WHERE site_id = ? ORDER BY id', site.id);
    const csv = ['timestamp_utc,type,message', ...rows.map((e) => [e.created_at, e.type, e.message].map(csvCell).join(','))].join('\r\n');
    const fname = `evidence-${new URL(site.url).hostname.replace(/[^\w.-]/g, '')}.csv`;
    return reply.type('text/csv; charset=utf-8').header('content-disposition', `attachment; filename="${fname}"`).send(csv);
  });

  app.get('/app/scans/:id', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const scan = one<Scan>(`SELECT * FROM scans WHERE id = ? AND user_id = ? AND status = 'done'`, Number((req.params as { id: string }).id), user.id);
    const site = scan?.site_id ? one<Site>('SELECT * FROM sites WHERE id = ? AND user_id = ?', scan.site_id, user.id) : undefined;
    if (!scan || !site) return reply.callNotFound();
    const d = scanDetails(scan.id);
    return sendPage(reply, scanPage({ ...ctxOf(req), user }, site, scan, d.findings, d.pages));
  });

  app.get('/app/sites/:id/statement', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const site = ownedSite(req, user);
    if (!site || site.kind !== 'client') return reply.callNotFound();
    const saved = site.statement_json ? (JSON.parse(site.statement_json) as Partial<StatementInput>) : {};
    const input = statementInputFor(site, user, saved, (req.query as Body).lang);
    return sendPage(reply, statementForm({ ...ctxOf(req), user }, site, input, site.statement_json ? buildStatement(input) : null));
  });

  app.post('/app/sites/:id/statement', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const site = ownedSite(req, user);
    if (!site || site.kind !== 'client') return reply.callNotFound();
    const b = req.body as Body;
    const conformance: Conformance = b.conformance === 'full' || b.conformance === 'non' ? b.conformance : 'partial';
    const days = Math.min(30, Math.max(1, Number.parseInt(str(b.responseDays, 3), 10) || 5));
    const saved: Partial<StatementInput> = {
      lang: isLang(b.lang) ? b.lang : 'en',
      orgName: str(b.orgName, 120) || site.name,
      siteUrl: safeUrl(str(b.siteUrl, 2000)) || site.url,
      serviceDescription: str(b.serviceDescription, 1200),
      contactEmail: normalizeEmail(b.contactEmail) ?? user.email,
      contactPhone: str(b.contactPhone, 40),
      responseDays: days,
      conformance,
      extraLimitations: str(b.extraLimitations, 2000),
      authority: str(b.authority, 200),
      preparedOn: /^\d{4}-\d{2}-\d{2}$/.test(str(b.preparedOn, 10)) ? str(b.preparedOn, 10) : today(),
    };
    run('UPDATE sites SET statement_json = ? WHERE id = ?', JSON.stringify(saved), site.id);
    logEvent(site.id, user.id, 'statement', `Accessibility statement saved (${saved.lang}, ${conformance}).`);
    return reply.redirect(`/app/sites/${site.id}/statement?lang=${saved.lang}`, 303);
  });

  app.get('/app/settings', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    return sendPage(reply, settingsPage({ ...ctxOf(req), user, flash: (req.query as Body).saved ? { kind: 'good', text: 'Branding saved.' } : null }));
  });

  app.post('/app/settings', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const b = req.body as Body;
    const logo = str(b.brand_logo_url, 500);
    const cta = str(b.brand_cta_url, 500);
    if (logo && !safeUrl(logo).startsWith('https://')) return sendPage(reply, settingsPage({ ...ctxOf(req), user }, 'The logo address must start with https://'), 400);
    if (cta && !safeUrl(cta) && !/^mailto:[^\s<>"]+$/.test(cta)) return sendPage(reply, settingsPage({ ...ctxOf(req), user }, 'The booking link must be a web address or a mailto: link.'), 400);
    run('UPDATE users SET brand_name = ?, brand_logo_url = ?, brand_color = ?, brand_cta_url = ? WHERE id = ?', str(b.brand_name, 80), logo, safeColor(b.brand_color), cta, user.id);
    return reply.redirect('/app/settings?saved=1', 303);
  });

  app.post('/app/account/delete', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    if (normalizeEmail((req.body as Body).confirm) !== user.email) {
      return sendPage(reply, settingsPage({ ...ctxOf(req), user }, 'Type your account email exactly to confirm deletion.'), 400);
    }
    destroySession(req, reply);
    run('DELETE FROM users WHERE id = ?', user.id);
    return sendPage(reply, messagePage(ctxOf(req, { user: null }), 'Account deleted', 'Your account, sites and scans have been removed.').body);
  });

  app.get('/app/billing', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const q = req.query as Body;
    return sendPage(reply, billingPage({ ...ctxOf(req), user }, q.interval === 'year' ? 'year' : 'month', str(q.status, 20)));
  });

  app.post('/billing/checkout', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    const b = req.body as Body;
    const plan = b.plan;
    if (!isPlanId(plan) || !(PAID_PLANS as readonly string[]).includes(plan)) return reply.code(400).send('Unknown plan');
    if (!billingEnabled()) {
      if (config.isProd) return sendPage(reply, messagePage(ctxOf(req), 'Billing unavailable', 'Payments are not configured yet. Please contact support.').body, 503);
      run(`UPDATE users SET plan = ?, plan_status = 'active' WHERE id = ?`, plan, user.id);
      return reply.redirect('/app/billing?status=success', 303);
    }
    const url = await createCheckoutSession(user, plan, b.interval === 'year' ? 'year' : 'month');
    return reply.redirect(url, 303);
  });

  app.post('/billing/portal', async (req, reply) => {
    const user = requireUser(req, reply);
    if (!user) return;
    if (!billingEnabled() || !user.stripe_customer_id) return reply.redirect('/app/billing', 303);
    return reply.redirect(await createPortalSession(user), 303);
  });

  // Stripe needs the exact raw body to verify the signature, so this route parses JSON itself.
  await app.register(async (scope) => {
    scope.addContentTypeParser('application/json', { parseAs: 'string', bodyLimit: 1024 * 1024 }, (_req, body, done) => done(null, body));
    scope.post('/webhooks/stripe', async (req, reply) => {
      const raw = req.body as string;
      if (!verifyStripeSignature(raw, req.headers['stripe-signature'] as string | undefined, config.stripe.webhookSecret)) {
        return reply.code(400).send({ error: 'bad signature' });
      }
      const processed = handleStripeEvent(JSON.parse(raw));
      return { received: true, processed };
    });
  });

  return app;
}
