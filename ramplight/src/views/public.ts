import { config } from '../config.ts';
import type { Finding, Scan, ScanPage } from '../db.ts';
import { html } from '../html.ts';
import type { SafeHtml } from '../html.ts';
import { PLANS } from '../plans.ts';
import type { Plan } from '../plans.ts';
import { csrfField, fmtDay, layout } from './layout.ts';
import type { PageCtx } from './layout.ts';
import { coverageNote, effortLine, findingsList, pagesTable, scanProgress, summaryStats } from './report.ts';

export function scanForm(csrf: string, value = '', error = ''): SafeHtml {
  return html`<form method="post" action="/scan" novalidate>
    ${csrfField(csrf)}
    <div class="field">
      <label for="scan-url">Website address</label>
      ${error ? html`<p class="error-text" id="scan-url-error">${error}</p>` : ''}
      <div class="scanform">
        <input id="scan-url" name="url" type="url" inputmode="url" autocomplete="url" placeholder="https://clientsite.com" value="${value}" required${error ? html` aria-invalid="true" aria-describedby="scan-url-error"` : ''}>
        <button class="btn" type="submit">Scan this page</button>
      </div>
      <p class="hint">Free, no account. One page, about 10 seconds.</p>
    </div>
  </form>`;
}

export function priceList(ctx: { csrf: string; signedIn: boolean; currentPlan?: string; interval?: 'month' | 'year' }): SafeHtml {
  const row = (p: Plan) => {
    const price = p.priceMonthly === 0 ? '$0' : ctx.interval === 'year' ? `$${p.priceYearly}/yr` : `$${p.priceMonthly}/mo`;
    let action: SafeHtml | string = '';
    if (ctx.signedIn && p.id !== 'free' && ctx.currentPlan !== p.id) {
      action = html`<form method="post" action="/billing/checkout">${csrfField(ctx.csrf)}<input type="hidden" name="plan" value="${p.id}"><input type="hidden" name="interval" value="${ctx.interval ?? 'month'}"><button class="btn small" type="submit">Choose ${p.name}<span class="visually-hidden"> plan</span></button></form>`;
    } else if (ctx.signedIn && ctx.currentPlan === p.id) {
      action = html`<span class="tag fixed">Current plan</span>`;
    }
    return html`<li>
      <div class="row"><span class="name">${p.name}</span><span class="dots" aria-hidden="true"></span><span class="price">${price}</span>${action}</div>
      <p class="what">${p.tagline}. ${p.features.join(' · ')}.</p>
    </li>`;
  };
  return html`<ul class="pricelist">${Object.values(PLANS).map(row)}</ul>`;
}

export function landingPage(ctx: PageCtx): string {
  return layout(
    { ...ctx, title: '', description: 'Accessibility scanning, white-label reports and monitoring built for web agencies. Win the project, deliver the fixes, bill the retainer.' },
    html`
<section class="hero" id="scan" aria-labelledby="hero-title">
  <div class="wrap hero-grid">
    <div>
      <p class="label">For web agencies and freelancers · WCAG 2.2 AA · ADA · EAA</p>
      <h1 id="hero-title">Your clients’ sites fail accessibility. That’s billable work.</h1>
      <p class="lede">${config.appName} scans a site, explains every barrier in plain English, and turns it into a white-label report you can send, a fix list your developers can follow, and monitoring you can bill as a monthly retainer.</p>
      ${scanForm(ctx.csrf)}
    </div>
    <figure class="excerpt" aria-labelledby="excerpt-cap">
      <header><span>Report · shop.example</span><span>Score 41 · D</span></header>
      <ol>
        <li><span class="sc">1.4.3</span><span>Low-contrast text</span><span class="n">×38</span></li>
        <li><span class="sc">1.1.1</span><span>Images without alt text</span><span class="n">×12</span></li>
        <li><span class="sc">2.4.4</span><span>Links with no name</span><span class="n">×7</span></li>
        <li><span class="sc">4.1.2</span><span>Buttons with no name</span><span class="n">×3</span></li>
        <li><span class="sc">3.1.1</span><span>Page language missing</span><span class="n">×1</span></li>
        <li><span class="sc">2.4.2</span><span>Page titles</span><span class="ok">pass</span></li>
      </ol>
      <figcaption id="excerpt-cap" class="label">Example layout of a report, not a real client</figcaption>
    </figure>
  </div>
</section>

<section class="fieldband" aria-labelledby="ratio-title">
  <div class="wrap">
    <p class="ratio" id="ratio-title">4.5:1</p>
    <div>
      <p>The contrast normal text needs to pass WCAG. Low contrast is the most common failure on the web, and 95.9% of the million most popular home pages have at least one detectable WCAG failure.</p>
      <cite>WebAIM Million, 2026 report</cite>
    </div>
  </div>
</section>

<section class="section" id="how" aria-labelledby="how-title">
  <div class="wrap">
    <div class="section-head"><p class="label">How it works</p><h2 id="how-title">One loop: find it, pitch it, fix it, keep it fixed.</h2></div>
    <ol class="loop">
      <li><span class="num">01 / Prospect</span><h3>Scan before the first call</h3><p>Run a prospect’s site and send a risk report with your logo and booking link on it. It is a reason to email that isn’t spam.</p></li>
      <li><span class="num">02 / Pitch</span><h3>The report prices itself</h3><p>Issue types ranked by severity, pages affected and a rough fix estimate in developer hours. Quote the project from it.</p></li>
      <li><span class="num">03 / Deliver</span><h3>Fixes a junior can follow</h3><p>Every issue says who it shuts out, how to fix it, code before and after, and where the setting lives in WordPress, Shopify, Webflow or Wix.</p></li>
      <li><span class="num">04 / Keep</span><h3>Monitoring you can bill</h3><p>Weekly or daily rescans. When a client uploads forty images without alt text, you hear first, and every fix lands in a dated evidence log.</p></li>
    </ol>
  </div>
</section>

<section class="section" aria-labelledby="claims-title">
  <div class="wrap">
    <div class="section-head"><p class="label">What we won’t say</p><h2 id="claims-title">No “100% compliant” badge. Ever.</h2></div>
    <div class="claims">
      <div><p class="big">57%</p><p>The share of issues automated testing found in Deque’s own audit data. A scan is the start of the work, and every report says so.</p></div>
      <div><p class="big">0</p><p>Overlay widgets. In 2025 the FTC fined the best-known overlay vendor $1M for claiming its widget made any site compliant. We fix the source.</p></div>
      <div><p class="big">6</p><p>Languages for accessibility statement drafts (EN, DE, FR, ES, NL, IT), built on the EU model statement. Drafts for your client to review, not legal advice.</p></div>
    </div>
  </div>
</section>

<section class="section" aria-labelledby="price-title">
  <div class="wrap">
    <div class="section-head"><p class="label">Pricing</p><h2 id="price-title">Priced per client book, not per page view.</h2></div>
    ${priceList({ csrf: ctx.csrf, signedIn: Boolean(ctx.user), currentPlan: ctx.user?.plan })}
    <p class="small muted">Prices in USD, excluding VAT where it applies. Annual plans get two months free. One client on a $150/month monitoring retainer pays for the Agency plan.</p>
    <p><a class="btn" href="/signup">Start free with one client site</a></p>
  </div>
</section>

<section class="section tight" aria-labelledby="faq-title">
  <div class="wrap">
    <div class="section-head"><p class="label">Questions</p><h2 id="faq-title">Straight answers</h2></div>
    <dl class="faq">
      <dt>Does a high score mean a site is compliant?</dt>
      <dd>No. It means the automated checks found little. Keyboard flow, screen-reader experience, captions and plain language need a person. The report lists what was and wasn’t checked, so you can sell the manual audit as the next step.</dd>
      <dt>What does the scanner check?</dt>
      <dd>It loads each page in headless Chromium and runs the open-source axe-core rules for WCAG 2.0, 2.1 and 2.2 at levels A and AA. It finds pages through the sitemap and the site’s own links.</dd>
      <dt>Can I scan pages behind a login?</dt>
      <dd>Not yet. Public pages only, on standard web ports.</dd>
      <dt>What do you store?</dt>
      <dd>Page addresses and titles, and short code snippets of the failing elements. No form submissions, no visitor data. Delete a site and its scans go with it.</dd>
    </dl>
  </div>
</section>`,
  );
}

export function pricingPage(ctx: PageCtx, interval: 'month' | 'year'): string {
  return layout(
    { ...ctx, title: 'Pricing', current: '/pricing', description: 'Ramplight plans for freelancers, agencies and studios.' },
    html`<section class="section"><div class="wrap">
      <div class="section-head"><p class="label">Pricing</p><h1>Priced per client book.</h1></div>
      <p><a href="/pricing${interval === 'year' ? '' : '?interval=year'}">${interval === 'year' ? 'Show monthly prices' : 'Show annual prices (two months free)'}</a></p>
      ${priceList({ csrf: ctx.csrf, signedIn: Boolean(ctx.user), currentPlan: ctx.user?.plan, interval })}
      <p class="small muted">USD, excluding VAT where it applies. Cancel any time from the billing page; your reports stay readable on the free plan.</p>
    </div></section>`,
  );
}

function authShell(title: string, body: SafeHtml): SafeHtml {
  return html`<section class="section"><div class="wrap"><div class="grid-2"><div><h1>${title}</h1></div><div class="panel">${body}</div></div></div></section>`;
}

export function signupPage(ctx: PageCtx, v: { email?: string; name?: string; error?: string } = {}): string {
  return layout(
    { ...ctx, title: 'Create account', noindex: true },
    authShell(
      'Create your account',
      html`<form method="post" action="/signup" novalidate>
        ${csrfField(ctx.csrf)}
        ${v.error ? html`<p class="notice bad" role="alert">${v.error}</p>` : ''}
        <div class="field"><label for="name">Agency or your name</label><input id="name" name="name" type="text" autocomplete="organization" value="${v.name ?? ''}" maxlength="120"></div>
        <div class="field"><label for="email">Work email</label><input id="email" name="email" type="email" autocomplete="email" value="${v.email ?? ''}" required></div>
        <div class="field"><label for="password">Password</label><p class="hint" id="pw-hint">At least 10 characters.</p><input id="password" name="password" type="password" autocomplete="new-password" aria-describedby="pw-hint" required minlength="10"></div>
        <button class="btn" type="submit">Create account</button>
        <p class="small muted">By creating an account you agree to the <a href="/legal/terms">terms</a> and <a href="/legal/privacy">privacy notice</a>. We email you about your scans; no marketing without asking.</p>
        <p class="small">Already have an account? <a href="/login">Sign in</a></p>
      </form>`,
    ),
  );
}

export function loginPage(ctx: PageCtx, v: { email?: string; error?: string; next?: string } = {}): string {
  return layout(
    { ...ctx, title: 'Sign in', current: '/login', noindex: true },
    authShell(
      'Sign in',
      html`<form method="post" action="/login" novalidate>
        ${csrfField(ctx.csrf)}
        <input type="hidden" name="next" value="${v.next ?? ''}">
        ${v.error ? html`<p class="notice bad" role="alert">${v.error}</p>` : ''}
        <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" value="${v.email ?? ''}" required></div>
        <div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn" type="submit">Sign in</button>
        <p class="small"><a href="/forgot">Forgot your password?</a> · <a href="/signup">Create an account</a></p>
      </form>`,
    ),
  );
}

export function forgotPage(ctx: PageCtx, sent = false): string {
  return layout(
    { ...ctx, title: 'Reset password', noindex: true },
    authShell(
      'Reset your password',
      sent
        ? html`<p role="status">If an account exists for that address, we have sent a reset link. It is valid for one hour.</p>`
        : html`<form method="post" action="/forgot" novalidate>${csrfField(ctx.csrf)}
            <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required></div>
            <button class="btn" type="submit">Send reset link</button></form>`,
    ),
  );
}

export function resetPage(ctx: PageCtx, token: string, error = ''): string {
  return layout(
    { ...ctx, title: 'Choose a new password', noindex: true },
    authShell(
      'Choose a new password',
      html`<form method="post" action="/reset" novalidate>${csrfField(ctx.csrf)}
        <input type="hidden" name="token" value="${token}">
        ${error ? html`<p class="notice bad" role="alert">${error}</p>` : ''}
        <div class="field"><label for="password">New password</label><p class="hint" id="pw-hint">At least 10 characters.</p><input id="password" name="password" type="password" autocomplete="new-password" aria-describedby="pw-hint" required minlength="10"></div>
        <button class="btn" type="submit">Save password</button></form>`,
    ),
  );
}

export function freeScanPage(ctx: PageCtx, scan: Scan, findings: Finding[], pages: ScanPage[]): string {
  let body: SafeHtml;
  if (scan.status === 'queued' || scan.status === 'running') body = scanProgress(scan);
  else if (scan.status === 'failed') body = html`<div class="notice bad" role="alert"><p><strong>We could not scan that page.</strong> ${scan.error ?? ''}</p></div>${scanForm(ctx.csrf, scan.url)}`;
  else
    body = html`${summaryStats(scan, findings, pages)}
      ${coverageNote}
      ${effortLine(findings)}
      <div class="notice"><p><strong>This was one page.</strong> Most problems repeat across templates. Create a free account to scan up to 10 pages, track fixes, and send a branded report to the site owner.</p><p><a class="btn" href="/signup">Scan the whole site free</a></p></div>
      <h2>What we found</h2>
      ${findingsList(findings)}`;
  return layout(
    { ...ctx, title: `Accessibility scan: ${scan.url}`, noindex: true },
    html`<div class="wrap app-main">
      <p class="crumbs"><a href="/">Home</a> / Free scan</p>
      <div class="page-title"><div><h1>Accessibility scan</h1><p class="mono small">${scan.url} · ${fmtDay(scan.created_at)}</p></div></div>
      ${body}
    </div>`,
  );
}

export function messagePage(ctx: PageCtx, title: string, text: string, status = 200): { status: number; body: string } {
  return { status, body: layout({ ...ctx, title, noindex: true }, html`<section class="section"><div class="wrap"><h1>${title}</h1><p>${text}</p><p><a href="/">Back to the home page</a></p></div></section>`) };
}

export function legalPage(ctx: PageCtx, which: 'privacy' | 'terms' | 'accessibility'): string {
  const name = config.appName;
  const pages: Record<string, { title: string; body: SafeHtml }> = {
    privacy: {
      title: 'Privacy notice',
      body: html`<p class="notice">Template: have this reviewed by a lawyer before launch and complete the bracketed details.</p>
        <p>[Company legal name, address, registration number] (“we”) operates ${name}. This notice explains what we collect and why.</p>
        <h2>What we collect</h2><ul><li>Account data: name, email address, password (stored only as a salted scrypt hash), branding you upload.</li><li>Billing data: handled by Stripe. We receive a customer ID and subscription status, never card numbers.</li><li>Scan data: addresses, titles and short code snippets of public web pages you ask us to scan.</li><li>Technical data: IP address of free scans (to prevent abuse), kept for 30 days.</li></ul>
        <h2>Why</h2><p>To provide the service you signed up for (contract), to prevent abuse (legitimate interest), and to meet legal obligations such as tax records.</p>
        <h2>Processors</h2><p>Hosting provider [to complete], Stripe (payments), [email provider] (transactional email).</p>
        <h2>Your rights</h2><p>You can access, correct, export or delete your data. Deleting your account removes your sites and scans. Contact ${config.supportEmail}. In the EU/UK you may complain to your data-protection authority.</p>`,
    },
    terms: {
      title: 'Terms of service',
      body: html`<p class="notice">Template: have this reviewed by a lawyer before launch.</p>
        <h2>The service</h2><p>${name} runs automated accessibility checks on public web pages and produces reports. Automated checks detect only part of accessibility barriers. ${name} does not certify that any website complies with the ADA, the European Accessibility Act, EN 301 549, WCAG or any other law or standard, and nothing in the service is legal advice.</p>
        <h2>Your responsibilities</h2><p>Only scan sites you own, manage, or have a legitimate business reason to review, at a reasonable rate. Do not use the service to attack or overload any site. You are responsible for what you send to your clients and prospects, including complying with anti-spam law when you contact them.</p>
        <h2>Billing</h2><p>Paid plans renew monthly or yearly until cancelled. Cancel any time; access continues until the end of the paid period. Prices exclude taxes unless stated.</p>
        <h2>Liability</h2><p>To the extent the law allows, our total liability is limited to the fees you paid in the 12 months before the claim.</p>`,
    },
    accessibility: {
      title: 'Accessibility statement',
      body: html`<p>We want ${name} to be usable by everyone, including the people our customers’ sites are meant to serve.</p>
        <h2>Status</h2><p>We aim for WCAG 2.2 level AA. Every release is checked with the same axe-core rules our scanner uses, plus keyboard testing. We believe the site is partially conformant: we have not yet had an independent manual audit.</p>
        <h2>Known limitations</h2><ul><li>Code samples inside reports reproduce the markup of scanned sites and may be long to read with a screen reader; they are inside collapsed sections.</li></ul>
        <h2>Feedback</h2><p>Found a barrier? Email <a href="mailto:${config.supportEmail}">${config.supportEmail}</a>. We aim to reply within 5 business days.</p>
        <p class="small muted">Last reviewed: 2026-12-19.</p>`,
    },
  };
  const p = pages[which]!;
  return layout({ ...ctx, title: p.title }, html`<section class="section"><div class="wrap"><div class="statement"><h1>${p.title}</h1>${p.body}</div></div></section>`);
}
