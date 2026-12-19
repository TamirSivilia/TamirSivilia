import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hmac } from '../src/security.ts';
import { escapeHtml, html, raw, safeColor, safeUrl } from '../src/html.ts';
import { assertScannableUrl, BlockedError, isBlockedAddress } from '../src/netguard.ts';
import { grade, pageScore } from '../src/scoring.ts';
import { hashPassword, normalizeEmail, validatePassword, verifyPassword } from '../src/security.ts';
import { verifyStripeSignature } from '../src/billing.ts';
import { buildStatement, LANGS, statementToText } from '../src/statement.ts';
import type { StatementInput } from '../src/statement.ts';
import { normalizePageUrl, parseSitemapLocs } from '../src/scanner.ts';
import { planFor } from '../src/plans.ts';

test('html escapes interpolations and nested arrays, keeps trusted fragments', () => {
  const evil = `<script>alert("x")</script>' \``;
  const out = html`<p title="${evil}">${evil}</p>${[html`<b>${'<i>'}</b>`]}${raw('<hr>')}`.value;
  assert.ok(!out.includes('<script>'));
  assert.ok(out.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39; &#96;'));
  assert.ok(out.includes('<b>&lt;i&gt;</b><hr>'));
  assert.equal(escapeHtml('a&b'), 'a&amp;b');
  assert.equal(html`${null}${undefined}${false}`.value, '');
});

test('safeUrl and safeColor reject dangerous values', () => {
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('data:text/html,hi'), '');
  assert.equal(safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeColor('red;background:url(x)'), '#1d3557');
  assert.equal(safeColor('#abc'), '#abc');
});

test('blocked address ranges', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.5.4', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::a9fe:a9fe', '2002:7f00:1::', 'not-an-ip']) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111', '::ffff:8.8.8.8']) assert.equal(isBlockedAddress(ip), false, ip);
});

test('URL shape checks before any network access', () => {
  const guard = { allowPrivate: false };
  for (const bad of ['ftp://example.com', 'http://user:pw@example.com', 'http://example.com:8080', 'http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://intranet/', 'http://printer.local/', 'http://169.254.169.254/latest/meta-data', 'nonsense']) {
    assert.throws(() => assertScannableUrl(bad, guard), BlockedError, bad);
  }
  assert.equal(assertScannableUrl('https://example.com/path?q=1', guard).hostname, 'example.com');
  assert.doesNotThrow(() => assertScannableUrl('http://127.0.0.1:5000/', { allowPrivate: true }));
});

test('scoring rewards clean pages and grows penalties sub-linearly', () => {
  assert.equal(pageScore([]), 100);
  const one = pageScore([{ impact: 'serious', nodeCount: 1 }]);
  const many = pageScore([{ impact: 'serious', nodeCount: 100 }]);
  const crit = pageScore([{ impact: 'critical', nodeCount: 1 }]);
  assert.ok(one > many && many > 0);
  assert.ok(crit < one);
  assert.ok(many > pageScore(Array.from({ length: 10 }, () => ({ impact: 'serious', nodeCount: 10 }))));
  assert.equal(grade(95), 'A');
  assert.equal(grade(10), 'F');
  assert.equal(grade(null), '–');
});

test('passwords hash and verify, inputs validate', async () => {
  const h = await hashPassword('correct horse battery');
  assert.ok(h.startsWith('scrypt$'));
  assert.equal(await verifyPassword('correct horse battery', h), true);
  assert.equal(await verifyPassword('wrong password!!', h), false);
  assert.equal(await verifyPassword('x', 'garbage'), false);
  assert.equal(normalizeEmail('  A@Example.COM '), 'a@example.com');
  assert.equal(normalizeEmail('nope'), null);
  assert.equal(normalizeEmail('a@b'), null);
  assert.ok(validatePassword('short'));
  assert.equal(validatePassword('long enough pw'), null);
});

test('Stripe signature verification', () => {
  const secret = 'whsec_test';
  const body = '{"id":"evt_1"}';
  const now = Date.now();
  const t = Math.floor(now / 1000);
  const good = `t=${t},v1=${hmac(secret, `${t}.${body}`)}`;
  assert.equal(verifyStripeSignature(body, good, secret, 300, now), true);
  assert.equal(verifyStripeSignature(body + ' ', good, secret, 300, now), false);
  assert.equal(verifyStripeSignature(body, good, 'other', 300, now), false);
  assert.equal(verifyStripeSignature(body, good, secret, 300, now + 3_600_000), false, 'replayed too late');
  assert.equal(verifyStripeSignature(body, undefined, secret), false);
  assert.equal(verifyStripeSignature(body, 't=1', secret), false);
});

test('statements build in every language with translated limitations', () => {
  const base: StatementInput = {
    lang: 'en', orgName: 'Acme <Shop>', siteUrl: 'https://acme.example', serviceDescription: 'Online shop for shirts.',
    contactEmail: 'a11y@acme.example', contactPhone: '', responseDays: 5, conformance: 'partial',
    limitations: ['image-alt', 'color-contrast', 'some-rare-rule'], extraLimitations: 'PDF invoices are not tagged.', authority: '',
    preparedOn: '2026-12-19', lastTested: '2026-12-18',
  };
  const titles = new Set<string>();
  for (const lang of LANGS) {
    const s = buildStatement({ ...base, lang });
    titles.add(s.title);
    const text = statementToText(s);
    assert.ok(text.includes('Acme <Shop>'), lang);
    assert.ok(text.includes('2026-12-19') && text.includes('a11y@acme.example'), lang);
    const limits = s.sections.find((x) => x.list && x.list.some((l) => l.includes('PDF')));
    assert.ok(limits && limits.list!.length === 4, `${lang} limitations: 2 known + extra + "other"`);
  }
  assert.equal(titles.size, LANGS.length, 'each language has its own title');
  const full = buildStatement({ ...base, conformance: 'full' });
  assert.ok(!full.sections.some((x) => x.list?.some((l) => l.includes('PDF'))), 'no limitation list when fully conformant');
});

test('crawler URL helpers', () => {
  assert.equal(normalizePageUrl('/a#top', 'https://x.test/'), 'https://x.test/a');
  assert.equal(normalizePageUrl('/a?utm_source=n&id=2', 'https://x.test/'), 'https://x.test/a?id=2');
  assert.equal(normalizePageUrl('/file.pdf', 'https://x.test/'), null);
  assert.equal(normalizePageUrl('mailto:a@b.c', 'https://x.test/'), null);
  const xml = '<urlset><url><loc>https://x.test/a</loc></url><url><loc><![CDATA[https://x.test/b?x=1&amp;y=2]]></loc></url></urlset>';
  assert.deepEqual(parseSitemapLocs(xml), ['https://x.test/a', 'https://x.test/b?x=1&y=2']);
});

test('lapsed subscriptions fall back to free limits', () => {
  assert.equal(planFor({ plan: 'agency', plan_status: 'active' }).id, 'agency');
  assert.equal(planFor({ plan: 'agency', plan_status: 'past_due' }).id, 'free');
  assert.equal(planFor({ plan: 'bogus', plan_status: 'active' }).id, 'free');
  assert.equal(planFor(null).id, 'free');
});

test('yearly Stripe prices map back to their plan', async () => {
  const { config } = await import('../src/config.ts');
  const { planForPrice } = await import('../src/billing.ts');
  config.stripe.prices.agency_yearly = 'price_agency_year';
  assert.equal(planForPrice('price_agency_year'), 'agency');
  assert.equal(planForPrice('price_unknown'), null);
  config.stripe.prices.agency_yearly = '';
});
