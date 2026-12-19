import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startFixtureServer } from './helpers.ts';
import { closeBrowser, scanSite } from '../src/scanner.ts';
import { BlockedError, guardedFetch, guardedLookup } from '../src/netguard.ts';

let fixture: Awaited<ReturnType<typeof startFixtureServer>>;
before(async () => {
  fixture = await startFixtureServer();
});
after(async () => {
  await closeBrowser();
  await fixture.close();
});

test('scans a multi-page site via links and sitemap and finds the planted failures', async () => {
  const result = await scanSite(`${fixture.origin}/`, { maxPages: 10, allowPrivate: true });
  const ok = result.pages.filter((p) => !p.error).map((p) => new URL(p.url).pathname).sort();
  assert.deepEqual(ok, ['/', '/about.html', '/contact.html', '/hidden.html'], 'hidden.html is only reachable through sitemap.xml');
  const rules = new Map(result.findings.map((f) => [f.ruleId, f]));
  for (const r of ['image-alt', 'button-name', 'link-name', 'color-contrast', 'html-has-lang']) assert.ok(rules.has(r), `expected ${r}`);
  assert.equal(rules.get('image-alt')!.pageCount, 2, 'missing alt on home and contact');
  assert.equal(result.pages.find((p) => p.url.endsWith('/about.html'))!.score, 100);
  assert.ok(result.score! > 0 && result.score! < 100);
  assert.match(result.axeVersion, /^\d+\.\d+/);
});

test('respects the page limit', async () => {
  const result = await scanSite(`${fixture.origin}/`, { maxPages: 2, allowPrivate: true });
  assert.equal(result.pages.length, 2);
});

test('SSRF: refuses private targets when private networks are not allowed', async () => {
  await assert.rejects(scanSite(`${fixture.origin}/`, { maxPages: 1, allowPrivate: false }), BlockedError);
});

test('SSRF: the connect-time DNS lookup rejects names that resolve to private addresses', async () => {
  const lookup = guardedLookup({ allowPrivate: false });
  const err = await new Promise<Error | null>((resolve) => (lookup as any)('localhost', {}, (e: Error | null) => resolve(e)));
  assert.ok(err instanceof BlockedError, 'localhost must be refused even though it is a valid name');
  const ok = await new Promise<Error | null>((resolve) => (guardedLookup({ allowPrivate: true }) as any)('localhost', {}, (e: Error | null) => resolve(e)));
  assert.equal(ok, null);
});

test('guarded fetch decodes responses and returns bodies', async () => {
  const res = await guardedFetch(`${fixture.origin}/about.html`, { allowPrivate: true });
  assert.equal(res.status, 200);
  assert.match(res.body.toString(), /About us/);
});
