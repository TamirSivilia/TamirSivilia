// Dogfooding: our own pages must pass the same WCAG 2.2 A/AA rules we sell, at desktop and phone widths.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startFixtureServer } from './helpers.ts';

process.env.NODE_ENV = 'test';
process.env.SCANNER_ALLOW_PRIVATE = '1';

const { buildApp } = await import('../src/app.ts');
const { initDb, one } = await import('../src/db.ts');
const { claimNextScan, processScan } = await import('../src/jobs.ts');
const { getBrowser, closeBrowser, WCAG_TAGS } = await import('../src/scanner.ts');

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
initDb(':memory:');
const app = await buildApp();
await app.listen({ port: 0, host: '127.0.0.1' });
const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
const fixture = await startFixtureServer();

after(async () => {
  await app.close();
  await closeBrowser();
  await fixture.close();
});

test('own pages pass axe-core WCAG 2.2 AA and do not overflow on phones', async () => {
  const browser = await getBrowser();
  const context = await browser.newContext({ bypassCSP: true, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${base}/signup`);
  await page.fill('#email', 'a11y@agency.test');
  await page.fill('#password', 'a-long-password');
  await page.click('button[type=submit]');
  await page.waitForURL('**/app');
  await page.fill('#c-name', 'Fixture');
  await page.fill('#c-url', `${fixture.origin}/`);
  await page.click('text=Add and scan');
  for (let s = claimNextScan(); s; s = claimNextScan()) await processScan(s);
  const site = one<{ id: number; share_token: string }>('SELECT id, share_token FROM sites')!;

  const paths = ['/', '/pricing', '/legal/accessibility', '/app', `/app/sites/${site.id}`, `/app/sites/${site.id}/statement`, '/app/settings', '/app/billing', `/r/${site.share_token}`];
  const failures: string[] = [];
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of paths) {
      await page.goto(base + path);
      await page.addScriptTag({ content: AXE });
      const v = await page.evaluate(async (tags) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const r = await (window as any).axe.run(document, { runOnly: { type: 'tag', values: tags } });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return r.violations.map((x: any) => `${x.id} (${x.nodes[0].target})`);
      }, WCAG_TAGS);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (v.length) failures.push(`${width}px ${path}: ${v.join(', ')}`);
      if (overflow > 1) failures.push(`${width}px ${path}: horizontal overflow ${overflow}px`);
    }
  }
  await context.close();
  assert.deepEqual(failures, []);
});
