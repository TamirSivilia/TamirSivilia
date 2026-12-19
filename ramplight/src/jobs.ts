// Database-backed scan queue, worker loop and monitoring scheduler.
// The queue lives in SQLite, so a crash or deploy never loses a requested scan.

import { config } from './config.ts';
import { all, db, logEvent, one, run, tx } from './db.ts';
import type { Issue, Scan, Site, User } from './db.ts';
import { sendMail } from './mailer.ts';
import { guideFor } from './rules.ts';
import { scanSite } from './scanner.ts';
import type { ScanResult } from './scanner.ts';
import { randomToken } from './security.ts';

export interface EnqueueInput {
  kind: 'free' | 'site';
  url: string;
  maxPages: number;
  siteId?: number | null;
  userId?: number | null;
  trigger?: 'manual' | 'monitor' | 'free' | 'onboarding';
  ip?: string | null;
}

export function enqueueScan(input: EnqueueInput): Scan {
  const token = randomToken(18);
  const { lastInsertRowid } = run(
    `INSERT INTO scans (site_id, user_id, kind, url, max_pages, trigger, public_token, requester_ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    input.siteId ?? null,
    input.userId ?? null,
    input.kind,
    input.url,
    input.maxPages,
    input.trigger ?? 'manual',
    token,
    input.ip ?? null,
  );
  return one<Scan>('SELECT * FROM scans WHERE id = ?', lastInsertRowid)!;
}

export function activeScanForSite(siteId: number): Scan | undefined {
  return one<Scan>(`SELECT * FROM scans WHERE site_id = ? AND status IN ('queued','running') ORDER BY id DESC LIMIT 1`, siteId);
}

export function claimNextScan(): Scan | undefined {
  return one<Scan>(
    `UPDATE scans SET status = 'running', started_at = datetime('now')
     WHERE id = (SELECT id FROM scans WHERE status = 'queued' ORDER BY id LIMIT 1)
     RETURNING *`,
  );
}

/** Put scans that were running when the process died back in the queue. */
export function recoverStaleScans(olderThanMinutes = 15): number {
  return run(`UPDATE scans SET status = 'queued' WHERE status = 'running' AND started_at < datetime('now', ?)`, `-${olderThanMinutes} minutes`).changes;
}

export interface IssueDiff {
  opened: string[];
  regressed: string[];
  fixed: string[];
  firstScan: boolean;
}

export function diffIssues(siteId: number, scanId: number, currentRules: string[]): IssueDiff {
  const existing = new Map(all<Issue>('SELECT * FROM issues WHERE site_id = ?', siteId).map((i) => [i.rule_id, i]));
  const firstScan = existing.size === 0 && !one('SELECT 1 FROM scans WHERE site_id = ? AND status = ? AND id <> ?', siteId, 'done', scanId);
  const diff: IssueDiff = { opened: [], regressed: [], fixed: [], firstScan };
  const current = new Set(currentRules);
  for (const rule of current) {
    const issue = existing.get(rule);
    if (!issue) {
      run(`INSERT INTO issues (site_id, rule_id, status, first_seen_scan, last_seen_scan) VALUES (?, ?, 'open', ?, ?)`, siteId, rule, scanId, scanId);
      diff.opened.push(rule);
    } else if (issue.status === 'fixed') {
      run(`UPDATE issues SET status = 'open', fixed_at = NULL, last_seen_scan = ? WHERE id = ?`, scanId, issue.id);
      diff.regressed.push(rule);
    } else {
      run('UPDATE issues SET last_seen_scan = ? WHERE id = ?', scanId, issue.id);
    }
  }
  for (const [rule, issue] of existing) {
    if (!current.has(rule) && issue.status === 'open') {
      run(`UPDATE issues SET status = 'fixed', fixed_at = datetime('now') WHERE id = ?`, issue.id);
      diff.fixed.push(rule);
    }
  }
  return diff;
}

const label = (rule: string) => guideFor(rule)?.title ?? rule;

function storeResult(scan: Scan, result: ScanResult): IssueDiff | null {
  return tx(() => {
    for (const p of result.pages) {
      run(
        'INSERT INTO scan_pages (scan_id, url, title, score, violations, needs_review, error) VALUES (?, ?, ?, ?, ?, ?, ?)',
        scan.id, p.url, p.title, p.score, p.findings.reduce((n, f) => n + f.nodeCount, 0), p.incompleteCount, p.error,
      );
    }
    for (const f of result.findings) {
      run(
        `INSERT INTO findings (scan_id, rule_id, impact, help, help_url, tags, node_count, page_count, pages_json, samples_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        scan.id, f.ruleId, f.impact, f.help, f.helpUrl, f.tags.join(','), f.nodeCount, f.pageCount, JSON.stringify(f.pages), JSON.stringify(f.samples),
      );
    }
    const okPages = result.pages.filter((p) => !p.error).length;
    if (okPages === 0) {
      const reason = result.pages[0]?.error ?? 'No page could be loaded.';
      run(`UPDATE scans SET status = 'failed', error = ?, finished_at = datetime('now'), pages_scanned = 0 WHERE id = ?`, reason, scan.id);
      if (scan.site_id) logEvent(scan.site_id, scan.user_id, 'scan_failed', `Scan failed: ${reason}`);
      return null;
    }
    run(
      `UPDATE scans SET status = 'done', score = ?, axe_version = ?, pages_scanned = ?, pages_total = ?, finished_at = datetime('now') WHERE id = ?`,
      result.score, result.axeVersion, result.pages.length, result.pages.length, scan.id,
    );
    if (!scan.site_id) return null;
    const diff = diffIssues(scan.site_id, scan.id, result.findings.map((f) => f.ruleId));
    logEvent(scan.site_id, scan.user_id, 'scan_done', `Scanned ${okPages} page(s) with axe-core ${result.axeVersion}: score ${result.score}, ${result.findings.length} issue type(s).`);
    for (const r of diff.fixed) logEvent(scan.site_id, scan.user_id, 'issue_fixed', `Resolved: ${label(r)}`);
    for (const r of diff.regressed) logEvent(scan.site_id, scan.user_id, 'issue_regressed', `Came back: ${label(r)}`);
    if (!diff.firstScan) for (const r of diff.opened) logEvent(scan.site_id, scan.user_id, 'issue_new', `New issue: ${label(r)}`);
    return diff;
  });
}

async function notifyRegressions(scan: Scan, diff: IssueDiff): Promise<void> {
  if (scan.trigger !== 'monitor' || diff.firstScan) return;
  const problems = [...diff.opened, ...diff.regressed];
  if (problems.length === 0) return;
  const site = one<Site>('SELECT * FROM sites WHERE id = ?', scan.site_id!);
  const user = site && one<User>('SELECT * FROM users WHERE id = ?', site.user_id);
  if (!site || !user || !user.email_verified) return;
  await sendMail({
    to: user.email,
    subject: `${site.name}: ${problems.length} new accessibility issue${problems.length === 1 ? '' : 's'}`,
    text: [
      `Scheduled monitoring found new problems on ${site.url}:`,
      '',
      ...problems.map((r) => `• ${label(r)}`),
      ...(diff.fixed.length ? ['', `Also ${diff.fixed.length} issue type(s) were resolved since the last scan.`] : []),
      '',
      `Open the report: ${config.baseUrl}/app/sites/${site.id}`,
    ].join('\n'),
  });
}

export async function processScan(scan: Scan): Promise<void> {
  try {
    const result = await scanSite(scan.url, {
      maxPages: scan.max_pages,
      onProgress: (done, total) => run('UPDATE scans SET pages_scanned = ?, pages_total = ? WHERE id = ?', done, total, scan.id),
    });
    const diff = storeResult(scan, result);
    if (diff) await notifyRegressions(scan, diff).catch((err) => console.error('notify failed', err));
  } catch (err) {
    const message = err instanceof Error ? err.message.split('\n')[0]!.slice(0, 300) : 'Unknown error';
    run(`UPDATE scans SET status = 'failed', error = ?, finished_at = datetime('now') WHERE id = ?`, message, scan.id);
    if (scan.site_id) logEvent(scan.site_id, scan.user_id, 'scan_failed', `Scan failed: ${message}`);
  }
}

const INTERVAL: Record<string, string> = { daily: '+1 day', weekly: '+7 days' };

export function scheduleDueScans(maxPagesFor: (userId: number) => number): number {
  const due = all<Site>(`SELECT * FROM sites WHERE monitor <> 'off' AND next_scan_at IS NOT NULL AND next_scan_at <= datetime('now') LIMIT 100`);
  let queued = 0;
  for (const site of due) {
    run('UPDATE sites SET next_scan_at = datetime(?, ?) WHERE id = ?', site.next_scan_at!, INTERVAL[site.monitor]!, site.id);
    // If the schedule fell far behind (server was down), move it forward from now.
    run(`UPDATE sites SET next_scan_at = datetime('now', ?) WHERE id = ? AND next_scan_at <= datetime('now')`, INTERVAL[site.monitor]!, site.id);
    if (activeScanForSite(site.id)) continue;
    enqueueScan({ kind: 'site', url: site.url, siteId: site.id, userId: site.user_id, maxPages: maxPagesFor(site.user_id), trigger: 'monitor' });
    queued++;
  }
  return queued;
}

let stopping = false;
let timers: NodeJS.Timeout[] = [];

export function startWorker(maxPagesFor: (userId: number) => number): void {
  stopping = false;
  recoverStaleScans();
  const loop = async (slot: number) => {
    if (stopping) return;
    let scan: Scan | undefined;
    try {
      scan = claimNextScan();
      if (scan) await processScan(scan);
    } catch (err) {
      console.error('worker error', err);
    }
    if (!stopping) timers[slot] = setTimeout(() => void loop(slot), scan ? 10 : 1000);
  };
  for (let i = 0; i < config.workerConcurrency; i++) void loop(i);
  const tick = () => {
    if (stopping) return;
    try {
      scheduleDueScans(maxPagesFor);
    } catch (err) {
      console.error('scheduler error', err);
    }
    timers.push(setTimeout(tick, 60_000));
  };
  tick();
}

export function stopWorker(): void {
  stopping = true;
  for (const t of timers) clearTimeout(t);
  timers = [];
}

export function isDbOpen(): boolean {
  return Boolean(db);
}
