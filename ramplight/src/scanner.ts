// Crawls a site and runs axe-core (WCAG 2.0/2.1/2.2 A and AA rules) on each page in headless Chromium.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import type { Browser, BrowserContext, Route } from 'playwright-core';
import { config } from './config.ts';
import { assertScannableUrl, guardedFetch } from './netguard.ts';
import { pageScore, siteScore } from './scoring.ts';

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
export const AXE_VERSION: string = require('axe-core/package.json').version;

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const SKIP_EXTENSIONS = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|zip|gz|rar|7z|mp4|mp3|mov|avi|webm|wav|docx?|xlsx?|pptx?|csv|xml|json|txt|woff2?|ttf|css|js|dmg|exe)$/i;

export interface NodeSample {
  target: string;
  html: string;
  summary: string;
}

export interface PageFinding {
  ruleId: string;
  impact: string | null;
  help: string;
  helpUrl: string;
  tags: string[];
  nodeCount: number;
  nodes: NodeSample[];
}

export interface PageResult {
  url: string;
  title: string;
  error: string | null;
  findings: PageFinding[];
  incompleteCount: number;
  score: number | null;
}

export interface AggregatedFinding {
  ruleId: string;
  impact: string | null;
  help: string;
  helpUrl: string;
  tags: string[];
  nodeCount: number;
  pageCount: number;
  pages: string[];
  samples: (NodeSample & { url: string })[];
}

export interface ScanResult {
  startUrl: string;
  pages: PageResult[];
  findings: AggregatedFinding[];
  score: number | null;
  axeVersion: string;
}

export interface ScanOptions {
  maxPages: number;
  allowPrivate?: boolean;
  onProgress?: (scanned: number, total: number) => void;
}

const sameSite = (a: string, b: string) => a.replace(/^www\./, '') === b.replace(/^www\./, '');

export function normalizePageUrl(href: string, base: string): string | null {
  try {
    const u = new URL(href, base);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    u.hash = '';
    if (SKIP_EXTENSIONS.test(u.pathname)) return null;
    for (const key of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/i.test(key)) u.searchParams.delete(key);
    return u.toString();
  } catch {
    return null;
  }
}

export function parseSitemapLocs(xml: string, limit = 1000): string[] {
  const out: string[] = [];
  const re = /<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)\s*(?:\]\]>)?\s*<\/loc>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && out.length < limit) out.push(m[1]!.replace(/&amp;/g, '&'));
  return out;
}

async function discoverFromSitemaps(origin: string, allowPrivate: boolean, limit: number): Promise<string[]> {
  const opts = { allowPrivate, timeoutMs: 10_000, maxBytes: 5 * 1024 * 1024 };
  const sitemapUrls = new Set<string>([`${origin}/sitemap.xml`]);
  try {
    const robots = await guardedFetch(`${origin}/robots.txt`, opts);
    if (robots.status === 200) {
      for (const line of robots.body.toString('utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*sitemap:\s*(\S+)/i);
        if (m) sitemapUrls.add(m[1]!);
      }
    }
  } catch {
    /* robots.txt is optional */
  }
  const pages: string[] = [];
  let fetched = 0;
  const queue = [...sitemapUrls];
  while (queue.length && fetched < 6 && pages.length < limit) {
    const url = queue.shift()!;
    fetched++;
    try {
      const res = await guardedFetch(url, opts);
      if (res.status !== 200) continue;
      const xml = res.body.toString('utf8');
      const locs = parseSitemapLocs(xml);
      if (/<sitemapindex/i.test(xml)) queue.push(...locs.slice(0, 5));
      else pages.push(...locs);
    } catch {
      /* ignore broken sitemaps */
    }
  }
  return pages.slice(0, limit);
}

function flattenHeaders(h: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) if (v !== undefined) out[k] = Array.isArray(v) ? v.join('\n') : v;
  return out;
}

async function newGuardedContext(browser: Browser, allowPrivate: boolean, budget: { bytes: number }): Promise<BrowserContext> {
  const context = await browser.newContext({
    userAgent: config.scanner.userAgent,
    bypassCSP: true,
    serviceWorkers: 'block',
    acceptDownloads: false,
    viewport: { width: 1280, height: 900 },
    ignoreHTTPSErrors: false,
  });
  await context.routeWebSocket(/.*/, (ws) => ws.close());
  await context.route('**/*', async (route: Route) => {
    const req = route.request();
    const url = req.url();
    if (!url.startsWith('http:') && !url.startsWith('https:')) return route.continue();
    const type = req.resourceType();
    if (type === 'media' || type === 'eventsource' || type === 'websocket' || type === 'manifest') return route.abort('blockedbyclient');
    if (budget.bytes > config.scanner.maxPageBytes) return route.abort('blockedbyclient');
    try {
      const res = await guardedFetch(url, {
        allowPrivate,
        method: req.method(),
        headers: req.headers(),
        body: req.postDataBuffer() ?? undefined,
        maxRedirects: 0,
        timeoutMs: 15_000,
        maxBytes: config.scanner.maxResourceBytes,
      });
      budget.bytes += res.body.length;
      await route.fulfill({ status: res.status, headers: flattenHeaders(res.headers), body: res.body });
    } catch {
      await route.abort('blockedbyclient').catch(() => {});
    }
  });
  return context;
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    p,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

interface RawPage {
  finalUrl: string;
  title: string;
  links: string[];
  findings: PageFinding[];
  incompleteCount: number;
}

async function scanOnePage(browser: Browser, url: string, allowPrivate: boolean): Promise<RawPage> {
  const budget = { bytes: 0 };
  const context = await newGuardedContext(browser, allowPrivate, budget);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(config.scanner.pageTimeoutMs);
    const response = await page.goto(url, { waitUntil: 'load', timeout: config.scanner.pageTimeoutMs });
    if (!response) throw new Error('No response from the page.');
    if (response.status() >= 400) throw new Error(`The page answered with HTTP ${response.status()}.`);
    const contentType = (await response.allHeaders())['content-type'] ?? '';
    if (contentType && !/html/i.test(contentType)) throw new Error('Not an HTML page.');
    await page.waitForLoadState('networkidle', { timeout: 4_000 }).catch(() => {});
    const finalUrl = page.url();
    assertScannableUrl(finalUrl, { allowPrivate });
    const title = (await page.title()).slice(0, 300);
    const links = await page.$$eval('a[href]', (els) => els.slice(0, 3000).map((e) => (e as HTMLAnchorElement).href));
    await page.addScriptTag({ content: AXE_SOURCE });
    const result = await withTimeout(
      page.evaluate(async (tags: string[]) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const axe = (window as any).axe;
        const r = await axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
        const flat = (t: unknown): string => (Array.isArray(t) ? t.map(flat).join(' >>> ') : String(t));
        return {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          violations: r.violations.map((v: any) => ({
            ruleId: String(v.id),
            impact: v.impact ?? null,
            help: String(v.help).slice(0, 300),
            helpUrl: String(v.helpUrl).slice(0, 500),
            tags: (v.tags as string[]).slice(0, 20),
            nodeCount: v.nodes.length,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            nodes: v.nodes.slice(0, 8).map((n: any) => ({
              target: flat(n.target).slice(0, 300),
              html: String(n.html).slice(0, 500),
              summary: String(n.failureSummary ?? '').slice(0, 600),
            })),
          })),
          incomplete: r.incomplete.length as number,
        };
      }, WCAG_TAGS),
      45_000,
      'Accessibility check',
    );
    return { finalUrl, title, links, findings: result.violations, incompleteCount: result.incomplete };
  } finally {
    await context.close().catch(() => {});
  }
}

export function aggregate(pages: PageResult[]): AggregatedFinding[] {
  const byRule = new Map<string, AggregatedFinding>();
  for (const p of pages) {
    for (const f of p.findings) {
      let agg = byRule.get(f.ruleId);
      if (!agg) {
        agg = { ruleId: f.ruleId, impact: f.impact, help: f.help, helpUrl: f.helpUrl, tags: f.tags, nodeCount: 0, pageCount: 0, pages: [], samples: [] };
        byRule.set(f.ruleId, agg);
      }
      agg.nodeCount += f.nodeCount;
      agg.pageCount += 1;
      if (agg.pages.length < 50) agg.pages.push(p.url);
      for (const n of f.nodes) if (agg.samples.length < 6) agg.samples.push({ ...n, url: p.url });
    }
  }
  const rank: Record<string, number> = { critical: 0, serious: 1, moderate: 2, minor: 3 };
  return [...byRule.values()].sort((a, b) => (rank[a.impact ?? 'moderate'] ?? 2) - (rank[b.impact ?? 'moderate'] ?? 2) || b.nodeCount - a.nodeCount);
}

let sharedBrowser: Promise<Browser> | null = null;

export function getBrowser(): Promise<Browser> {
  if (!sharedBrowser) {
    sharedBrowser = chromium
      .launch({ executablePath: config.scanner.chromiumPath, chromiumSandbox: process.env.CHROMIUM_SANDBOX === '1', args: ['--disable-dev-shm-usage'] })
      .then((b) => {
        b.on('disconnected', () => {
          sharedBrowser = null;
        });
        return b;
      })
      .catch((err) => {
        sharedBrowser = null;
        throw err;
      });
  }
  return sharedBrowser;
}

export async function closeBrowser(): Promise<void> {
  if (!sharedBrowser) return;
  const b = await sharedBrowser.catch(() => null);
  sharedBrowser = null;
  await b?.close().catch(() => {});
}

export async function scanSite(startUrl: string, opts: ScanOptions): Promise<ScanResult> {
  const allowPrivate = opts.allowPrivate ?? config.scanner.allowPrivateNetworks;
  const maxPages = Math.max(1, Math.min(opts.maxPages, config.scanner.maxPagesHardCap));
  const start = assertScannableUrl(startUrl, { allowPrivate }).toString();
  const browser = await getBrowser();

  const queue: string[] = [start];
  const seen = new Set<string>([start]);
  const pages: PageResult[] = [];
  let siteHost = new URL(start).hostname;
  let sitemapLoaded = maxPages === 1;

  const enqueue = (href: string, base: string) => {
    const u = normalizePageUrl(href, base);
    if (!u || seen.has(u) || !sameSite(new URL(u).hostname, siteHost)) return;
    seen.add(u);
    queue.push(u);
  };

  while (queue.length && pages.length < maxPages) {
    const url = queue.shift()!;
    opts.onProgress?.(pages.length, Math.min(maxPages, pages.length + queue.length + 1));
    try {
      const raw = await scanOnePage(browser, url, allowPrivate);
      if (pages.length === 0) siteHost = new URL(raw.finalUrl).hostname;
      const finalNorm = normalizePageUrl(raw.finalUrl, raw.finalUrl) ?? raw.finalUrl;
      if (pages.some((p) => p.url === finalNorm)) continue; // redirect to a page we already have
      seen.add(finalNorm);
      pages.push({ url: finalNorm, title: raw.title, error: null, findings: raw.findings, incompleteCount: raw.incompleteCount, score: pageScore(raw.findings) });
      for (const link of raw.links) enqueue(link, raw.finalUrl);
      if (!sitemapLoaded) {
        sitemapLoaded = true;
        const origin = new URL(raw.finalUrl).origin;
        for (const loc of await discoverFromSitemaps(origin, allowPrivate, maxPages * 3)) enqueue(loc, origin);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message.split('\n')[0]!.slice(0, 300) : 'Unknown error';
      pages.push({ url, title: '', error: message, findings: [], incompleteCount: 0, score: null });
      if (pages.length === 1 && queue.length === 0) break;
    }
    if (queue.length) await new Promise((r) => setTimeout(r, 200)); // be polite to the site
  }
  opts.onProgress?.(pages.length, pages.length);
  const ok = pages.filter((p) => p.error === null);
  return { startUrl: start, pages, findings: aggregate(ok), score: siteScore(ok.map((p) => p.score!)), axeVersion: AXE_VERSION };
}
