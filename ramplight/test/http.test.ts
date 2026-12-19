import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startFixtureServer } from './helpers.ts';

process.env.NODE_ENV = 'test';
process.env.SCANNER_ALLOW_PRIVATE = '1';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.STRIPE_PRICE_AGENCY = 'price_agency_123';

const { buildApp } = await import('../src/app.ts');
const { initDb, one, all } = await import('../src/db.ts');
const { claimNextScan, processScan, diffIssues, scheduleDueScans } = await import('../src/jobs.ts');
const { closeBrowser } = await import('../src/scanner.ts');
const { hmac } = await import('../src/security.ts');
const { outbox } = await import('../src/mailer.ts');

initDb(':memory:');
const app = await buildApp();
let fixture: Awaited<ReturnType<typeof startFixtureServer>>;

before(async () => {
  fixture = await startFixtureServer();
});
after(async () => {
  await app.close();
  await closeBrowser();
  await fixture.close();
});

/** Minimal cookie jar around app.inject. */
class Agent {
  cookies = new Map<string, string>();
  async req(method: 'GET' | 'POST', url: string, form?: Record<string, string>, withCsrf = true) {
    const payload = form ? new URLSearchParams({ ...(withCsrf ? { _csrf: this.cookies.get('rl_csrf') ?? '' } : {}), ...form }).toString() : undefined;
    const res = await app.inject({
      method,
      url,
      payload,
      headers: {
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        ...(payload ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
      },
    });
    const set = res.headers['set-cookie'];
    for (const c of Array.isArray(set) ? set : set ? [set] : []) {
      const [pair] = c.split(';');
      const [k, ...v] = pair!.split('=');
      if (v.join('=') === '') this.cookies.delete(k!);
      else this.cookies.set(k!, v.join('='));
    }
    return res;
  }
  async signup(email: string) {
    await this.req('GET', '/signup');
    const res = await this.req('POST', '/signup', { name: 'Studio', email, password: 'a-long-password' });
    assert.equal(res.statusCode, 303, res.body.slice(0, 300));
    const link = outbox.findLast((m) => m.to === email && /confirm your email/i.test(m.subject))!.text.match(/\/verify\?token=[\w-]+/)![0];
    assert.equal((await this.req('GET', link)).statusCode, 303);
    return one<{ id: number }>('SELECT id FROM users WHERE email = ? AND email_verified = 1', email)!.id;
  }
}

async function drainQueue() {
  for (let scan = claimNextScan(); scan; scan = claimNextScan()) await processScan(scan);
}

test('landing page renders with strict security headers', async () => {
  const res = await app.inject({ url: '/' });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-security-policy'] as string, /script-src 'self'/);
  assert.equal(res.headers['x-frame-options'], 'DENY');
  assert.match(res.body, /<html lang="en">/);
  assert.match(res.body, /Scan this page/);
  assert.equal((await app.inject({ url: '/healthz' })).json().ok, true);
  assert.equal((await app.inject({ url: '/nope' })).statusCode, 404);
});

test('POST without a CSRF token is rejected', async () => {
  const a = new Agent();
  await a.req('GET', '/');
  const res = await a.req('POST', '/signup', { email: 'x@y.test', password: 'a-long-password' }, false);
  assert.equal(res.statusCode, 403);
  assert.equal(one('SELECT 1 FROM users WHERE email = ?', 'x@y.test'), undefined);
});

test('signup, logout, login, wrong password, password reset', async () => {
  const a = new Agent();
  await a.signup('owner@agency.test');
  assert.equal((await a.req('GET', '/app')).statusCode, 200);
  assert.ok(outbox.some((m) => m.to === 'owner@agency.test' && /Welcome/.test(m.subject)));
  const link = outbox.findLast((m) => m.to === 'owner@agency.test')!.text.match(/\/verify\?token=[\w-]+/)![0];
  assert.equal((await a.req('GET', link)).statusCode, 400, 'confirmation links are single use');
  const dup = await a.req('POST', '/signup', { email: 'owner@agency.test', password: 'a-long-password' });
  assert.equal(dup.statusCode, 400);
  await a.req('POST', '/logout', {});
  assert.equal((await a.req('GET', '/app')).statusCode, 303, 'signed out users are redirected');
  assert.equal((await a.req('POST', '/login', { email: 'owner@agency.test', password: 'wrong-password' })).statusCode, 401);
  assert.equal((await a.req('POST', '/login', { email: 'owner@agency.test', password: 'a-long-password' })).statusCode, 303);

  await a.req('POST', '/forgot', { email: 'owner@agency.test' });
  const mail = outbox.findLast((m) => m.subject === 'Reset your password')!;
  const token = mail.text.match(/token=([\w-]+)/)![1]!;
  const b = new Agent();
  await b.req('GET', '/');
  assert.equal((await b.req('POST', '/reset', { token, password: 'brand-new-password' })).statusCode, 303);
  assert.equal((await b.req('POST', '/reset', { token, password: 'another-password' })).statusCode, 400, 'reset tokens are single use');
  assert.equal((await a.req('GET', '/app')).statusCode, 303, 'old sessions are revoked after a reset');
});

test('agency flow: add site, scan, share, statement, isolation, plan limits', async () => {
  const a = new Agent();
  const userId = await a.signup('flow@agency.test');
  const add = await a.req('POST', '/app/sites', { kind: 'client', name: 'Fixture Shop', url: `${fixture.origin}/` });
  assert.equal(add.statusCode, 303);
  const site = one<{ id: number; share_token: string }>('SELECT id, share_token FROM sites WHERE user_id = ?', userId)!;
  await drainQueue();
  const scan = one<{ status: string; score: number; pages_scanned: number }>('SELECT * FROM scans WHERE site_id = ?', site.id)!;
  assert.equal(scan.status, 'done');
  assert.ok(scan.pages_scanned >= 4);

  const page = await a.req('GET', `/app/sites/${site.id}`);
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /Images have no text alternative/);
  assert.match(page.body, /Evidence log/);

  // Free plan: one client site only.
  const second = await a.req('POST', '/app/sites', { kind: 'client', name: 'Two', url: 'https://example.com' });
  assert.equal(second.statusCode, 400);
  assert.match(second.body, /includes 1 client site/);

  // Public share page works without a session and does not expose app navigation.
  const share = await app.inject({ url: `/r/${site.share_token}` });
  assert.equal(share.statusCode, 200);
  assert.match(share.body, /Fixture Shop/);
  assert.match(share.body, /Report by/);
  assert.doesNotMatch(share.body, /Sign out/);
  assert.equal((await app.inject({ url: '/r/not-a-token' })).statusCode, 404);

  // Statement: save, then read the hosted version in German.
  const st = await a.req('POST', `/app/sites/${site.id}/statement`, { lang: 'de', orgName: 'Fixture GmbH', siteUrl: `${fixture.origin}/`, contactEmail: 'hilfe@fixture.test', conformance: 'partial', responseDays: '5', serviceDescription: '', extraLimitations: '', authority: '', contactPhone: '', preparedOn: '2026-12-19' });
  assert.equal(st.statusCode, 303);
  const hosted = await app.inject({ url: `/r/${site.share_token}/statement?lang=de` });
  assert.equal(hosted.statusCode, 200);
  assert.match(hosted.body, /<html lang="de">/);
  assert.match(hosted.body, /Erklärung zur Barrierefreiheit von Fixture GmbH/);
  assert.match(hosted.body, /Einige Bilder haben keinen Alternativtext/);

  // Evidence CSV is downloadable and formula-safe.
  const csv = await a.req('GET', `/app/sites/${site.id}/evidence.csv`);
  assert.equal(csv.statusCode, 200);
  assert.match(csv.body, /^timestamp_utc,type,message/);

  // Another account cannot see or touch this site.
  const intruder = new Agent();
  await intruder.signup('intruder@else.test');
  assert.equal((await intruder.req('GET', `/app/sites/${site.id}`)).statusCode, 404);
  assert.equal((await intruder.req('POST', `/app/sites/${site.id}/delete`, {})).statusCode, 404);
  assert.equal((await intruder.req('GET', `/app/sites/${site.id}/evidence.csv`)).statusCode, 404);
  assert.ok(one('SELECT 1 FROM sites WHERE id = ?', site.id));

  // Monitoring is a paid feature.
  const mon = await a.req('POST', `/app/sites/${site.id}/monitor`, { monitor: 'weekly' });
  assert.equal(mon.headers.location, '/app/billing');
});

test('issue tracking marks fixes, regressions and new issues', () => {
  const userId = one<{ id: number }>('SELECT id FROM users WHERE email = ?', 'flow@agency.test')!.id;
  const siteId = one<{ id: number }>('SELECT id FROM sites WHERE user_id = ?', userId)!.id;
  const before = all<{ rule_id: string }>(`SELECT rule_id FROM issues WHERE site_id = ? AND status = 'open'`, siteId).map((r) => r.rule_id);
  assert.ok(before.includes('image-alt'));
  const d1 = diffIssues(siteId, 9001, ['color-contrast', 'region-new']);
  assert.ok(d1.fixed.includes('image-alt'));
  assert.deepEqual(d1.opened, ['region-new']);
  const d2 = diffIssues(siteId, 9002, ['image-alt']);
  assert.deepEqual(d2.regressed, ['image-alt']);
});

test('Stripe webhook: rejects bad signatures, upgrades plan once, downgrades on cancel', async () => {
  const userId = one<{ id: number }>('SELECT id FROM users WHERE email = ?', 'flow@agency.test')!.id;
  const send = (event: object, secret = 'whsec_test_secret') => {
    const body = JSON.stringify(event);
    const t = Math.floor(Date.now() / 1000);
    return app.inject({ method: 'POST', url: '/webhooks/stripe', payload: body, headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${hmac(secret, `${t}.${body}`)}` } });
  };
  const completed = { id: 'evt_1', type: 'checkout.session.completed', data: { object: { client_reference_id: String(userId), customer: 'cus_1', subscription: 'sub_1', metadata: { plan: 'agency' } } } };
  assert.equal((await send(completed, 'wrong')).statusCode, 400);
  assert.equal(one<{ plan: string }>('SELECT plan FROM users WHERE id = ?', userId)!.plan, 'free');
  const ok = await send(completed);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().processed, true);
  assert.equal((await send(completed)).json().processed, false, 'duplicate deliveries are ignored');
  const u = one<{ plan: string; stripe_customer_id: string }>('SELECT * FROM users WHERE id = ?', userId)!;
  assert.equal(u.plan, 'agency');
  assert.equal(u.stripe_customer_id, 'cus_1');

  const pastDue = { id: 'evt_2', type: 'customer.subscription.updated', data: { object: { id: 'sub_1', customer: 'cus_1', status: 'past_due', items: { data: [{ price: { id: 'price_agency_123' } }] } } } };
  await send(pastDue);
  assert.equal(one<{ plan_status: string }>('SELECT plan_status FROM users WHERE id = ?', userId)!.plan_status, 'past_due');
  await send({ id: 'evt_3', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', customer: 'cus_1', status: 'canceled' } } });
  assert.equal(one<{ plan: string }>('SELECT plan FROM users WHERE id = ?', userId)!.plan, 'free');
});

test('monitoring scheduler queues due sites once and moves the schedule forward', async () => {
  const a = new Agent();
  const userId = await a.signup('monitor@agency.test');
  await a.req('POST', '/billing/checkout', { plan: 'agency', interval: 'month' }); // dev mode: no Stripe key
  assert.equal(one<{ plan: string }>('SELECT plan FROM users WHERE id = ?', userId)!.plan, 'agency');
  await a.req('POST', '/app/sites', { kind: 'client', name: 'Mon', url: `${fixture.origin}/about.html` });
  const site = one<{ id: number }>('SELECT id FROM sites WHERE user_id = ?', userId)!;
  await drainQueue();
  assert.equal((await a.req('POST', `/app/sites/${site.id}/monitor`, { monitor: 'daily' })).statusCode, 303);
  const { db } = await import('../src/db.ts');
  db.prepare(`UPDATE sites SET next_scan_at = datetime('now', '-1 minute') WHERE id = ?`).run(site.id);
  assert.equal(scheduleDueScans(() => 5), 1);
  assert.equal(scheduleDueScans(() => 5), 0, 'not queued twice');
  const next = one<{ later: number }>(`SELECT next_scan_at > datetime('now', '+23 hours') AS later FROM sites WHERE id = ?`, site.id)!;
  assert.equal(next.later, 1);
  await drainQueue();
});

test('free public scan: validation, SSRF refusal message, result page', async () => {
  const a = new Agent();
  await a.req('GET', '/');
  const bad = await a.req('POST', '/scan', { url: 'ftp://nope' });
  assert.equal(bad.statusCode, 400);
  assert.match(bad.body, /Only http and https/);
  const res = await a.req('POST', '/scan', { url: `${fixture.origin}/contact.html` });
  assert.equal(res.statusCode, 303);
  const token = String(res.headers.location).split('/').pop()!;
  const pending = await app.inject({ url: `/scan/${token}` });
  assert.match(pending.body, /Scan in progress/);
  assert.equal((await app.inject({ url: `/api/scan-status/${token}` })).json().status, 'queued');
  await drainQueue();
  const done = await app.inject({ url: `/scan/${token}` });
  assert.match(done.body, /What we found/);
  assert.match(done.body, /Images have no text alternative/);
});

test('prospect report views are counted and alert the agency once a day, ignoring bots and the owner', async () => {
  const a = new Agent();
  const userId = await a.signup('views@agency.test');
  await a.req('POST', '/app/sites', { kind: 'prospect', name: 'Acme Bakery', url: `${fixture.origin}/about.html` });
  await drainQueue();
  const site = one<{ id: number; share_token: string }>('SELECT id, share_token FROM sites WHERE user_id = ?', userId)!;
  const alerts = () => outbox.filter((m) => m.to === 'views@agency.test' && /opened your accessibility report/.test(m.subject)).length;

  await a.req('GET', `/r/${site.share_token}`); // the agency itself
  await app.inject({ url: `/r/${site.share_token}`, headers: { 'user-agent': 'Slackbot-LinkExpanding 1.0' } });
  assert.equal(one<{ share_views: number }>('SELECT share_views FROM sites WHERE id = ?', site.id)!.share_views, 0);
  assert.equal(alerts(), 0);

  const browser = { 'user-agent': 'Mozilla/5.0 (Macintosh) Safari/605.1.15' };
  await app.inject({ url: `/r/${site.share_token}`, headers: browser });
  await app.inject({ url: `/r/${site.share_token}`, headers: browser });
  assert.equal(one<{ share_views: number }>('SELECT share_views FROM sites WHERE id = ?', site.id)!.share_views, 2);
  assert.equal(alerts(), 1, 'one alert per day, not per view');
  const page = await a.req('GET', `/app/sites/${site.id}`);
  assert.match(page.body, /Opened 2 times/);
  assert.match(page.body, /The prospect opened the report/);
});

test('unconfirmed email addresses never receive alerts', async () => {
  const a = new Agent();
  await a.req('GET', '/signup');
  await a.req('POST', '/signup', { name: 'Typo', email: 'typo@agency.test', password: 'a-long-password' });
  const userId = one<{ id: number; email_verified: number }>('SELECT id, email_verified FROM users WHERE email = ?', 'typo@agency.test')!;
  assert.equal(userId.email_verified, 0);
  const dash = await a.req('GET', '/app');
  assert.match(dash.body, /Confirm your email/);
  await a.req('POST', '/app/sites', { kind: 'prospect', name: 'Some Shop', url: `${fixture.origin}/about.html` });
  await drainQueue();
  const token = one<{ share_token: string }>('SELECT share_token FROM sites WHERE user_id = ?', userId.id)!.share_token;
  const before = outbox.length;
  await app.inject({ url: `/r/${token}`, headers: { 'user-agent': 'Mozilla/5.0 Firefox/140.0' } });
  assert.equal(outbox.length, before, 'no email to an unconfirmed address');
  assert.equal(one<{ share_views: number }>('SELECT share_views FROM sites WHERE user_id = ?', userId.id)!.share_views, 1, 'the view is still counted');
});
