// SSRF protection for everything the scanner fetches.
//
// The scanner never lets Chromium open network connections on its own: every browser request is
// intercepted and performed by `guardedFetch`, whose DNS lookup rejects private, loopback,
// link-local, metadata and other reserved addresses *at connect time*. Validating inside the
// lookup (instead of resolving once and connecting later) closes the DNS-rebinding gap.

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';
import type { LookupFunction } from 'node:net';

export class BlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlockedError';
  }
}

const blockList = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blockList.addSubnet(addr, prefix, 'ipv4');
for (const [addr, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001:db8::', 32],
  ['100::', 64], ['2001::', 23],
] as const) blockList.addSubnet(addr, prefix, 'ipv6');

/** Extract an embedded IPv4 address from IPv4-mapped, NAT64 and 6to4 IPv6 forms. */
function embeddedIPv4(ip: string): string | null {
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^(?:0*:)*:?ffff:(\d+\.\d+\.\d+\.\d+)$/) ?? lower.match(/^64:ff9b::(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1]!;
  const hexMapped = lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMapped) {
    const hi = parseInt(hexMapped[1]!, 16);
    const lo = parseInt(hexMapped[2]!, 16);
    return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  const sixToFour = lower.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4}):/);
  if (sixToFour) {
    const hi = parseInt(sixToFour[1]!, 16);
    const lo = parseInt(sixToFour[2]!, 16);
    return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  return null;
}

export function isBlockedAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 0) return true;
  if (family === 4) return blockList.check(ip, 'ipv4');
  const v4 = embeddedIPv4(ip);
  if (v4) return blockList.check(v4, 'ipv4');
  return blockList.check(ip, 'ipv6');
}

export interface GuardOptions {
  allowPrivate: boolean;
}

/** Validate a URL's shape before any network activity. Returns the parsed URL. */
export function assertScannableUrl(input: string, opts: GuardOptions): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new BlockedError('That is not a valid web address.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new BlockedError('Only http and https addresses can be scanned.');
  if (url.username || url.password) throw new BlockedError('Addresses with credentials cannot be scanned.');
  if (opts.allowPrivate) return url;
  if (url.port && url.port !== '80' && url.port !== '443') throw new BlockedError('Only standard web ports (80 and 443) can be scanned.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isBlockedAddress(host)) throw new BlockedError('Private or reserved network addresses cannot be scanned.');
  } else if (!host.includes('.') || /(^|\.)(localhost|local|internal|localdomain|home\.arpa|corp|lan)$/i.test(host)) {
    throw new BlockedError('That host name is not a public website.');
  }
  return url;
}

export function guardedLookup(opts: GuardOptions): LookupFunction {
  return ((hostname: string, options: dns.LookupOptions, callback: (...args: unknown[]) => void) => {
    dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
      if (err) return callback(err);
      const list = addresses as dns.LookupAddress[];
      if (!opts.allowPrivate) {
        const bad = list.find((a) => isBlockedAddress(a.address));
        if (bad || list.length === 0) return callback(new BlockedError(`Blocked address for ${hostname}`));
      }
      if (options && (options as { all?: boolean }).all) return callback(null, list);
      const first = list[0]!;
      callback(null, first.address, first.family);
    });
  }) as unknown as LookupFunction;
}

export interface FetchResult {
  url: string;
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

export interface FetchOptions extends GuardOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: Buffer | string;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number; // 0 = return redirects to the caller
}

const HOP_BY_HOP = new Set(['host', 'connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'content-length', 'accept-encoding']);

export async function guardedFetch(input: string, opts: FetchOptions): Promise<FetchResult> {
  let current = input;
  const maxRedirects = opts.maxRedirects ?? 5;
  for (let hop = 0; ; hop++) {
    const res = await fetchOnce(current, opts);
    const location = res.headers.location;
    if (maxRedirects > 0 && res.status >= 300 && res.status < 400 && location) {
      if (hop >= maxRedirects) throw new BlockedError('Too many redirects.');
      current = new URL(location, current).toString();
      continue;
    }
    return res;
  }
}

function fetchOnce(input: string, opts: FetchOptions): Promise<FetchResult> {
  const url = assertScannableUrl(input, opts);
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const maxBytes = opts.maxBytes ?? 8 * 1024 * 1024;
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(opts.headers ?? {})) if (!HOP_BY_HOP.has(k.toLowerCase())) headers[k] = v;
  headers['accept-encoding'] = 'gzip, deflate, br';
  const lib = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    const req = lib.request(
      url,
      { method: opts.method ?? 'GET', headers, lookup: guardedLookup(opts), timeout: timeoutMs, agent: false },
      (res) => {
        const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase();
        let stream: NodeJS.ReadableStream = res;
        if (encoding === 'gzip' || encoding === 'x-gzip') stream = res.pipe(zlib.createGunzip());
        else if (encoding === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (encoding === 'br') stream = res.pipe(zlib.createBrotliDecompress());
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            req.destroy(new BlockedError('Response too large.'));
            return;
          }
          chunks.push(chunk);
        });
        stream.on('error', reject);
        stream.on('end', () => {
          const outHeaders = { ...res.headers };
          delete outHeaders['content-encoding'];
          delete outHeaders['content-length'];
          delete outHeaders['transfer-encoding'];
          resolve({ url: url.toString(), status: res.statusCode ?? 0, headers: outHeaders, body: Buffer.concat(chunks) });
        });
      },
    );
    const timer = setTimeout(() => req.destroy(new Error('Request timed out.')), timeoutMs);
    req.on('close', () => clearTimeout(timer));
    req.on('timeout', () => req.destroy(new Error('Request timed out.')));
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}
