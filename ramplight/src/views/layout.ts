import { config } from '../config.ts';
import type { User } from '../db.ts';
import { html, raw } from '../html.ts';
import type { SafeHtml } from '../html.ts';

export interface PageCtx {
  title: string;
  csrf: string;
  user?: User | null;
  current?: string;
  description?: string;
  flash?: { kind: 'good' | 'bad' | 'info'; text: string } | null;
  noindex?: boolean;
  extraCss?: string[];
  /** White-label pages: no Ramplight header/footer. */
  bare?: boolean;
  lang?: string;
}

export const csrfField = (csrf: string) => html`<input type="hidden" name="_csrf" value="${csrf}">`;

function nav(ctx: PageCtx): SafeHtml {
  const link = (href: string, label: string) => html`<a href="${href}"${ctx.current === href ? raw(' aria-current="page"') : ''}>${label}</a>`;
  if (ctx.user) {
    return html`<nav class="nav" aria-label="Main">
      ${link('/app', 'Dashboard')} ${link('/app/settings', 'Branding')} ${link('/app/billing', 'Plan')}
      <form method="post" action="/logout">${csrfField(ctx.csrf)}<button class="btn link" type="submit">Sign out</button></form>
    </nav>`;
  }
  return html`<nav class="nav" aria-label="Main">
    ${link('/#how', 'How it works')} ${link('/pricing', 'Pricing')} ${link('/login', 'Sign in')}
    <a class="btn small" href="/signup">Start free</a>
  </nav>`;
}

export function layout(ctx: PageCtx, body: SafeHtml): string {
  const title = ctx.title ? `${ctx.title} – ${config.appName}` : `${config.appName}: accessibility work for web agencies`;
  const flash = ctx.flash ? html`<div class="wrap"><p class="notice ${ctx.flash.kind === 'info' ? '' : ctx.flash.kind}" role="status">${ctx.flash.text}</p></div>` : '';
  return `<!doctype html>${html`<html lang="${ctx.lang ?? 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
${ctx.description ? html`<meta name="description" content="${ctx.description}">` : ''}
${ctx.noindex ? raw('<meta name="robots" content="noindex">') : ''}
<link rel="stylesheet" href="/static/app.css">
${(ctx.extraCss ?? []).map((href) => html`<link rel="stylesheet" href="${href}">`)}
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<script src="/static/app.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${ctx.bare ? '' : html`<header class="site-head"><div class="wrap">
  <a class="wordmark" href="${ctx.user ? '/app' : '/'}"><span class="lamp" aria-hidden="true"></span>${config.appName}</a>
  ${nav(ctx)}
</div></header>`}
${flash}
<main id="main" tabindex="-1">
${body}
</main>
${ctx.bare ? '' : footer()}
</body>
</html>`}`;
}

function footer(): SafeHtml {
  return html`<footer class="site-foot">
  <div class="wrap">
    <div>
      <p><strong>${config.appName}</strong> finds machine-detectable WCAG 2.2 issues and tracks their fixes. It does not certify compliance and is not legal advice.</p>
      <p class="muted">[To complete before launch: company legal name, registration number and address.] Contact: <a href="mailto:${config.supportEmail}">${config.supportEmail}</a></p>
    </div>
    <div><p class="label">Product</p><ul><li><a href="/pricing">Pricing</a></li><li><a href="/#scan">Free scan</a></li><li><a href="/signup">Create account</a></li></ul></div>
    <div><p class="label">Legal</p><ul><li><a href="/legal/accessibility">Accessibility statement</a></li><li><a href="/legal/privacy">Privacy</a></li><li><a href="/legal/terms">Terms</a></li></ul></div>
  </div>
  <div class="wrap"><p class="bleed" aria-hidden="true">${config.appName}</p></div>
</footer>`;
}

export function fmtDate(sqlDate: string | null | undefined): string {
  if (!sqlDate) return '–';
  const d = new Date(sqlDate.replace(' ', 'T') + (sqlDate.endsWith('Z') ? '' : 'Z'));
  return Number.isNaN(d.getTime()) ? sqlDate : d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

export function fmtDay(sqlDate: string | null | undefined): string {
  return sqlDate ? fmtDate(sqlDate).slice(0, 10) : '–';
}
