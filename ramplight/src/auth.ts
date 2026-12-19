import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { one, run } from './db.ts';
import type { User } from './db.ts';
import { randomToken, safeEqual, sha256 } from './security.ts';

export const SESSION_COOKIE = 'rl_session';
export const CSRF_COOKIE = 'rl_csrf';
const SESSION_DAYS = 30;

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
    csrf: string;
  }
}

const cookieBase = () => ({ path: '/', httpOnly: true, sameSite: 'lax' as const, secure: config.isProd });

export function createSession(reply: FastifyReply, userId: number): void {
  const token = randomToken(32);
  run(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', ?))`, sha256(token), userId, `+${SESSION_DAYS} days`);
  reply.setCookie(SESSION_COOKIE, token, { ...cookieBase(), maxAge: SESSION_DAYS * 86400 });
}

export function destroySession(req: FastifyRequest, reply: FastifyReply): void {
  const token = req.cookies[SESSION_COOKIE];
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function destroyAllSessions(userId: number): void {
  run('DELETE FROM sessions WHERE user_id = ?', userId);
}

/** onRequest hook: loads the user from the session cookie and makes sure a CSRF cookie exists. */
export async function loadSession(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  req.user = null;
  const token = req.cookies[SESSION_COOKIE];
  if (token && token.length < 100) {
    const user = one<User>(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
      sha256(token),
    );
    if (user) req.user = user;
  }
  let csrf = req.cookies[CSRF_COOKIE];
  if (!csrf || csrf.length !== 43) {
    csrf = randomToken(32);
    reply.setCookie(CSRF_COOKIE, csrf, cookieBase());
  }
  req.csrf = csrf;
}

/** Rejects state-changing requests without a matching CSRF token or from a foreign origin. */
export function checkCsrf(req: FastifyRequest): boolean {
  const origin = req.headers.origin;
  if (origin && origin !== config.baseUrl && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return false;
  const body = req.body as Record<string, unknown> | undefined;
  const sent = typeof body?._csrf === 'string' ? body._csrf : '';
  return sent.length > 0 && safeEqual(sent, req.csrf);
}

export function requireUser(req: FastifyRequest, reply: FastifyReply): User | null {
  if (req.user) return req.user;
  void reply.redirect(`/login?next=${encodeURIComponent(req.url)}`, 303);
  return null;
}

export function safeNext(next: unknown): string {
  return typeof next === 'string' && /^\/(?!\/)[\w\-/?=&.%]*$/.test(next) ? next : '/app';
}
