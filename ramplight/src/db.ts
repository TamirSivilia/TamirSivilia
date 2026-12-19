import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export let db: DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT 'free',
  plan_status TEXT NOT NULL DEFAULT 'active',
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  brand_name TEXT NOT NULL DEFAULT '',
  brand_logo_url TEXT NOT NULL DEFAULT '',
  brand_color TEXT NOT NULL DEFAULT '#1d3557',
  brand_cta_url TEXT NOT NULL DEFAULT '',
  onboarded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS email_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sites (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('client','prospect')),
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  monitor TEXT NOT NULL DEFAULT 'off' CHECK (monitor IN ('off','weekly','daily')),
  next_scan_at TEXT,
  share_token TEXT NOT NULL UNIQUE,
  statement_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sites_user ON sites(user_id, kind);
CREATE INDEX IF NOT EXISTS sites_due ON sites(monitor, next_scan_at);
CREATE TABLE IF NOT EXISTS scans (
  id INTEGER PRIMARY KEY,
  site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('free','site')),
  url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  trigger TEXT NOT NULL DEFAULT 'manual',
  max_pages INTEGER NOT NULL DEFAULT 1,
  pages_scanned INTEGER NOT NULL DEFAULT 0,
  pages_total INTEGER NOT NULL DEFAULT 0,
  score INTEGER,
  error TEXT,
  public_token TEXT NOT NULL UNIQUE,
  axe_version TEXT,
  requester_ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  started_at TEXT,
  finished_at TEXT
);
CREATE INDEX IF NOT EXISTS scans_queue ON scans(status, id);
CREATE INDEX IF NOT EXISTS scans_site ON scans(site_id, id);
CREATE TABLE IF NOT EXISTS scan_pages (
  id INTEGER PRIMARY KEY,
  scan_id INTEGER NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  score INTEGER,
  violations INTEGER NOT NULL DEFAULT 0,
  needs_review INTEGER NOT NULL DEFAULT 0,
  error TEXT
);
CREATE INDEX IF NOT EXISTS scan_pages_scan ON scan_pages(scan_id);
CREATE TABLE IF NOT EXISTS findings (
  id INTEGER PRIMARY KEY,
  scan_id INTEGER NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  rule_id TEXT NOT NULL,
  impact TEXT,
  help TEXT NOT NULL,
  help_url TEXT NOT NULL,
  tags TEXT NOT NULL,
  node_count INTEGER NOT NULL,
  page_count INTEGER NOT NULL,
  pages_json TEXT NOT NULL,
  samples_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS findings_scan ON findings(scan_id);
CREATE TABLE IF NOT EXISTS issues (
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  rule_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','fixed','ignored')),
  first_seen_scan INTEGER NOT NULL,
  last_seen_scan INTEGER NOT NULL,
  fixed_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  UNIQUE (site_id, rule_id)
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS events_site ON events(site_id, id);
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  scan_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

export function initDb(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  migrate();
  return db;
}

/** Additive migrations for databases created by earlier versions. */
function migrate(): void {
  const cols = (table: string) => new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
  const sites = cols('sites');
  if (!sites.has('share_views')) db.exec('ALTER TABLE sites ADD COLUMN share_views INTEGER NOT NULL DEFAULT 0');
  if (!sites.has('last_viewed_at')) db.exec('ALTER TABLE sites ADD COLUMN last_viewed_at TEXT');
  if (!cols('users').has('email_verified')) db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
  if (!sites.has('last_view_notified_at')) db.exec('ALTER TABLE sites ADD COLUMN last_view_notified_at TEXT');
}

export function tx<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ---- Row types -------------------------------------------------------------

export interface User {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  plan: string;
  plan_status: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  brand_name: string;
  brand_logo_url: string;
  brand_color: string;
  brand_cta_url: string;
  onboarded: number;
  email_verified: number;
  created_at: string;
}

export interface Site {
  id: number;
  user_id: number;
  kind: 'client' | 'prospect';
  name: string;
  url: string;
  monitor: 'off' | 'weekly' | 'daily';
  next_scan_at: string | null;
  share_token: string;
  statement_json: string | null;
  created_at: string;
  share_views: number;
  last_viewed_at: string | null;
  last_view_notified_at: string | null;
}

export interface Scan {
  id: number;
  site_id: number | null;
  user_id: number | null;
  kind: 'free' | 'site';
  url: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  trigger: string;
  max_pages: number;
  pages_scanned: number;
  pages_total: number;
  score: number | null;
  error: string | null;
  public_token: string;
  axe_version: string | null;
  requester_ip: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface ScanPage {
  id: number;
  scan_id: number;
  url: string;
  title: string;
  score: number | null;
  violations: number;
  needs_review: number;
  error: string | null;
}

export interface Finding {
  id: number;
  scan_id: number;
  rule_id: string;
  impact: string | null;
  help: string;
  help_url: string;
  tags: string;
  node_count: number;
  page_count: number;
  pages_json: string;
  samples_json: string;
}

export interface Issue {
  id: number;
  site_id: number;
  rule_id: string;
  status: 'open' | 'fixed' | 'ignored';
  first_seen_scan: number;
  last_seen_scan: number;
  fixed_at: string | null;
  note: string;
}

export interface EventRow {
  id: number;
  site_id: number | null;
  user_id: number | null;
  type: string;
  message: string;
  created_at: string;
}

// node:sqlite returns plain objects; these helpers give them their row types.
export function one<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function all<T>(sql: string, ...params: (string | number | null)[]): T[] {
  return db.prepare(sql).all(...params) as unknown as T[];
}

export function run(sql: string, ...params: (string | number | null)[]): { changes: number; lastInsertRowid: number } {
  const r = db.prepare(sql).run(...params);
  return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
}

export function logEvent(siteId: number | null, userId: number | null, type: string, message: string): void {
  run('INSERT INTO events (site_id, user_id, type, message) VALUES (?, ?, ?, ?)', siteId, userId, type, message);
}
