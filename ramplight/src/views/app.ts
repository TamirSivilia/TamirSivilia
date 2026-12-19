import { billingEnabled, config } from '../config.ts';
import type { EventRow, Finding, Issue, Scan, ScanPage, Site, User } from '../db.ts';
import { html, safeUrl } from '../html.ts';
import type { SafeHtml } from '../html.ts';
import { planFor } from '../plans.ts';
import { LANG_NAMES, LANGS, statementToText } from '../statement.ts';
import type { Statement, StatementInput } from '../statement.ts';
import { csrfField, fmtDate, fmtDay, layout } from './layout.ts';
import type { PageCtx } from './layout.ts';
import { priceList } from './public.ts';
import { coverageNote, effortLine, findingsList, pagesTable, scanProgress, scoreBadge, summaryStats } from './report.ts';

export interface SiteRow extends Site {
  last_score: number | null;
  last_scan_at: string | null;
  open_issues: number;
}

export interface DashboardData {
  clients: SiteRow[];
  prospects: SiteRow[];
  prospectsThisMonth: number;
  hasScan: boolean;
}

function siteTable(rows: SiteRow[], caption: string, kind: 'client' | 'prospect'): SafeHtml {
  if (!rows.length) return html``;
  return html`<div class="table-wrap" role="region" aria-label="${caption}" tabindex="0"><table>
    <caption>${caption}</caption>
    <thead><tr><th scope="col">Site</th><th scope="col" class="num">Score</th><th scope="col" class="num">Open issue types</th><th scope="col">Last scan</th>${kind === 'client' ? html`<th scope="col">Monitoring</th>` : html`<th scope="col" class="num">Report opened</th>`}</tr></thead>
    <tbody>${rows.map(
      (s) => html`<tr>
        <th scope="row"><a href="/app/sites/${s.id}">${s.name}</a><br><span class="mono small muted">${s.url}</span></th>
        <td class="num">${scoreBadge(s.last_score)}</td>
        <td class="num">${s.last_scan_at ? s.open_issues : '–'}</td>
        <td>${s.last_scan_at ? fmtDay(s.last_scan_at) : 'Not scanned yet'}</td>
        ${kind === 'client' ? html`<td>${s.monitor === 'off' ? 'Off' : s.monitor === 'daily' ? 'Daily' : 'Weekly'}</td>` : html`<td class="num">${s.share_views ? `${s.share_views}×` : 'No'}</td>`}
      </tr>`,
    )}</tbody></table></div>`;
}

function addSiteForm(ctx: PageCtx, kind: 'client' | 'prospect'): SafeHtml {
  const id = kind === 'client' ? 'c' : 'p';
  return html`<form method="post" action="/app/sites" class="panel" novalidate>
    ${csrfField(ctx.csrf)}<input type="hidden" name="kind" value="${kind}">
    <h2>${kind === 'client' ? 'Add a client site' : 'New prospect report'}</h2>
    <div class="field"><label for="${id}-name">${kind === 'client' ? 'Client name' : 'Prospect name'}</label><input id="${id}-name" name="name" type="text" maxlength="120" required></div>
    <div class="field"><label for="${id}-url">Website address</label><input id="${id}-url" name="url" type="url" inputmode="url" placeholder="https://" required></div>
    <button class="btn" type="submit">${kind === 'client' ? 'Add and scan' : 'Scan and create report'}</button>
  </form>`;
}

export function dashboardPage(ctx: PageCtx & { user: User }, d: DashboardData): string {
  const plan = planFor(ctx.user);
  const branded = Boolean(ctx.user.brand_name);
  const shared = d.clients.length + d.prospects.length > 0 && d.hasScan;
  const steps: [boolean, SafeHtml][] = [
    [d.clients.length + d.prospects.length > 0, html`Add a client site or a prospect below`],
    [d.hasScan, html`Let the first scan finish (a few minutes for a full site)`],
    [branded, html`<a href="/app/settings">Add your agency name and logo</a> so reports carry your brand`],
    [shared, html`Open a site and copy its share link to send the report`],
  ];
  const showOnboarding = steps.some(([done]) => !done);
  return layout(
    { ...ctx, title: 'Dashboard', current: '/app', noindex: true },
    html`<div class="wrap app-main">
      <div class="page-title"><div><p class="label">${ctx.user.brand_name || ctx.user.email}</p><h1>Dashboard</h1></div>
        <p class="mono small">Plan ${plan.name} · Client sites ${d.clients.length}/${plan.clientSites} · Prospect reports this month ${d.prospectsThisMonth}/${plan.prospectsPerMonth}${plan.id === 'free' ? html` · <a href="/app/billing">Upgrade</a>` : ''}</p></div>
      ${!ctx.user.email_verified
        ? html`<div class="notice"><p><strong>Confirm your email</strong> (${ctx.user.email}) to get scan alerts and “prospect opened your report” emails. The link is in your inbox.</p>
            <form method="post" action="/app/verify/resend">${csrfField(ctx.csrf)}<button class="btn small ghost" type="submit">Send the link again</button></form></div>`
        : ''}
      ${showOnboarding
        ? html`<section class="panel onboard" aria-labelledby="ob-title"><h2 id="ob-title">Get your first report out</h2><ol>${steps.map(
            ([done, text]) => html`<li class="${done ? 'done' : ''}">${done ? html`<span class="visually-hidden">Done: </span>` : ''}${text}</li>`,
          )}</ol></section>`
        : ''}
      <div class="grid-side">
        <div>
          <h2>Client sites</h2>
          ${d.clients.length ? siteTable(d.clients, 'Client sites you maintain', 'client') : html`<p class="empty">No client sites yet. Add the site you maintain most often; it becomes your first retainer pitch.</p>`}
          <h2>Prospect reports</h2>
          ${d.prospects.length ? siteTable(d.prospects, 'Prospects you have scanned', 'prospect') : html`<p class="empty">Scan a prospect’s site to get a branded report you can send with a first email.</p>`}
        </div>
        <div>${addSiteForm(ctx, 'client')}${addSiteForm(ctx, 'prospect')}</div>
      </div>
    </div>`,
  );
}

export interface SitePageData {
  site: Site;
  latest: Scan | undefined;
  active: Scan | undefined;
  findings: Finding[];
  pages: ScanPage[];
  issues: Map<string, Issue>;
  history: Scan[];
  events: EventRow[];
}

function pitchEmail(user: User, site: Site, scan: Scan | undefined, findings: Finding[]): string {
  const link = `${config.baseUrl}/r/${site.share_token}`;
  const top = findings.slice(0, 3).map((f) => `- ${f.help}`).join('\n');
  return [
    `Subject: A few accessibility issues on ${new URL(site.url).hostname}`,
    '',
    'Hi [first name],',
    '',
    `I ran an automated accessibility check on ${site.url}${scan?.score != null ? ` and it scored ${scan.score}/100` : ''}. The issues that stood out:`,
    top || '- (scan still running)',
    '',
    'These are among the most common reasons for accessibility complaints, and most can be fixed once in the theme. The full report is here, no login needed:',
    link,
    '',
    'Happy to walk you through it in 15 minutes, no obligation.',
    '',
    user.brand_name || user.name || '[Your name]',
  ].join('\n');
}

export function sitePage(ctx: PageCtx & { user: User }, d: SitePageData): string {
  const { site, latest } = d;
  const plan = planFor(ctx.user);
  const shareUrl = `${config.baseUrl}/r/${site.share_token}`;
  const isClient = site.kind === 'client';
  return layout(
    { ...ctx, title: site.name, noindex: true },
    html`<div class="wrap app-main">
      <p class="crumbs"><a href="/app">Dashboard</a> / ${isClient ? 'Client site' : 'Prospect'}</p>
      <div class="page-title">
        <div><h1>${site.name}</h1><p class="mono small"><a href="${safeUrl(site.url)}" rel="noopener noreferrer">${site.url}</a></p></div>
        <div class="actions no-print">
          <form method="post" action="/app/sites/${site.id}/scan">${csrfField(ctx.csrf)}<button class="btn" type="submit"${d.active ? ' disabled' : ''}>${d.active ? 'Scan running' : 'Scan now'}</button></form>
          <a class="btn ghost" href="/r/${site.share_token}">Open client view</a>
          ${isClient ? html`<a class="btn ghost" href="/app/sites/${site.id}/statement">Accessibility statement</a>` : ''}
        </div>
      </div>
      ${d.active ? scanProgress(d.active) : ''}
      <div class="grid-side">
        <div>
          ${latest
            ? html`${summaryStats(latest, d.findings, d.pages)}${coverageNote}${effortLine(d.findings)}
                <h2>Issues in the latest scan</h2>
                ${findingsList(d.findings, { issues: d.issues })}
                ${pagesTable(d.pages)}`
            : d.active
              ? html``
              : html`<p class="empty">No finished scan yet. ${d.history[0]?.status === 'failed' ? html`<span class="error-text">Last attempt failed: ${d.history[0].error}</span>` : 'Start one with “Scan now”.'}</p>`}
        </div>
        <div class="no-print">
          <section class="panel" aria-labelledby="share-title">
            <h2 id="share-title">Share with ${isClient ? 'your client' : 'the prospect'}</h2>
            <p class="small">${plan.whiteLabel ? 'Read-only report with your branding. No login needed.' : 'Read-only report. Upgrade to put your own logo on it.'}</p>
            <div class="field"><label for="share-url">Report link</label><input id="share-url" type="text" readonly value="${shareUrl}"></div>
            <button class="btn small ghost" type="button" data-copy="#share-url" hidden>Copy link</button>
            <p class="small muted">${site.share_views ? `Opened ${site.share_views} time${site.share_views === 1 ? '' : 's'}, last ${fmtDate(site.last_viewed_at)}.` : 'Not opened yet.'}${isClient ? '' : ' You get an email when the prospect opens it.'}</p>
          </section>
          ${!isClient
            ? html`<section class="panel" aria-labelledby="pitch-title"><h2 id="pitch-title">First email</h2>
                <div class="field"><label for="pitch">Draft to adapt, then send from your own inbox</label><textarea id="pitch" rows="14">${pitchEmail(ctx.user, site, latest, d.findings)}</textarea></div>
                <button class="btn small ghost" type="button" data-copy="#pitch" hidden>Copy email</button>
                <p class="small muted">Send to a named person at a business you have a reason to contact, and include an opt-out line where your local anti-spam law asks for one.</p></section>`
            : html`<form class="panel" method="post" action="/app/sites/${site.id}/monitor">${csrfField(ctx.csrf)}
                <h2>Monitoring</h2>
                <fieldset><legend>Rescan automatically</legend>
                  ${(['off', 'weekly', 'daily'] as const).map(
                    (m) => html`<div class="choice"><input type="radio" id="m-${m}" name="monitor" value="${m}"${site.monitor === m ? ' checked' : ''}${plan.monitoring.includes(m) ? '' : ' disabled'}><label for="m-${m}">${m === 'off' ? 'Off' : m === 'weekly' ? 'Weekly' : 'Daily'}${plan.monitoring.includes(m) ? '' : ' (paid plans)'}</label></div>`,
                  )}
                </fieldset>
                ${site.monitor !== 'off' ? html`<p class="small muted">Next scan: ${fmtDate(site.next_scan_at)}. You get an email when new issues appear.</p>` : ''}
                <button class="btn small" type="submit">Save</button></form>`}
          <section class="panel" aria-labelledby="log-title"><h2 id="log-title">Evidence log</h2>
            <p class="small muted">Dated record of scans and fixes. Useful if the client ever needs to show good-faith progress.</p>
            ${d.events.length ? html`<ol class="timeline">${d.events.map((e) => html`<li><time datetime="${e.created_at.replace(' ', 'T')}Z">${fmtDate(e.created_at)}</time><span>${e.message}</span></li>`)}</ol>` : html`<p class="small">Nothing yet.</p>`}
            <p><a href="/app/sites/${site.id}/evidence.csv">Download as CSV</a></p>
          </section>
          <section class="panel" aria-labelledby="hist-title"><h2 id="hist-title">Scan history</h2>
            ${d.history.length ? html`<ol class="timeline">${d.history.map((s) => html`<li><time>${fmtDate(s.created_at)}</time><span>${s.status === 'done' ? html`<a href="/app/scans/${s.id}">Score ${s.score}</a> · ${s.pages_scanned} page(s)` : s.status === 'failed' ? html`Failed: ${s.error}` : s.status}</span></li>`)}</ol>` : html`<p class="small">No scans yet.</p>`}
          </section>
          <form method="post" action="/app/sites/${site.id}/delete" data-confirm="Delete this site and all its scans? This cannot be undone.">${csrfField(ctx.csrf)}<button class="btn small danger" type="submit">Delete site</button></form>
        </div>
      </div>
    </div>`,
  );
}

export function scanPage(ctx: PageCtx & { user: User }, site: Site, scan: Scan, findings: Finding[], pages: ScanPage[]): string {
  return layout(
    { ...ctx, title: `${site.name} scan`, noindex: true },
    html`<div class="wrap app-main">
      <p class="crumbs"><a href="/app">Dashboard</a> / <a href="/app/sites/${site.id}">${site.name}</a> / Scan ${fmtDay(scan.created_at)}</p>
      <div class="page-title"><h1>Scan of ${fmtDate(scan.created_at)}</h1><button class="btn ghost no-print" type="button" data-print hidden>Print or save as PDF</button></div>
      ${summaryStats(scan, findings, pages)}${coverageNote}${effortLine(findings)}
      ${findingsList(findings)}
      ${pagesTable(pages)}
      <p class="small muted">Engine: axe-core ${scan.axe_version ?? ''} in headless Chromium. Rules: WCAG 2.0, 2.1, 2.2 levels A and AA.</p>
    </div>`,
  );
}

export function settingsPage(ctx: PageCtx & { user: User }, error = ''): string {
  const u = ctx.user;
  const plan = planFor(u);
  return layout(
    { ...ctx, title: 'Branding', current: '/app/settings', noindex: true },
    html`<div class="wrap app-main">
      <div class="page-title"><h1>Branding and account</h1></div>
      <div class="grid-2">
        <form class="panel" method="post" action="/app/settings" novalidate>${csrfField(ctx.csrf)}
          <h2>Client-facing branding</h2>
          ${error ? html`<p class="notice bad" role="alert">${error}</p>` : ''}
          ${plan.whiteLabel ? '' : html`<p class="notice">On the free plan, shared reports also say “Report by ${config.appName}”. Paid plans remove it.</p>`}
          <div class="field"><label for="brand_name">Agency name</label><input id="brand_name" name="brand_name" type="text" maxlength="80" value="${u.brand_name}"></div>
          <div class="field"><label for="brand_logo_url">Logo address</label><p class="hint" id="logo-hint">An https link to a PNG or SVG, about 300 × 80 px.</p><input id="brand_logo_url" name="brand_logo_url" type="url" aria-describedby="logo-hint" value="${u.brand_logo_url}"></div>
          <div class="field"><label for="brand_color">Accent colour</label><input id="brand_color" name="brand_color" type="color" value="${u.brand_color}"></div>
          <div class="field"><label for="brand_cta_url">Booking or contact link</label><p class="hint" id="cta-hint">Shown on prospect reports as “Book a call”. Calendly, your contact page, or a mailto: link.</p><input id="brand_cta_url" name="brand_cta_url" type="text" aria-describedby="cta-hint" value="${u.brand_cta_url}"></div>
          <button class="btn" type="submit">Save branding</button>
        </form>
        <div>
          <section class="panel"><h2>Account</h2><p>${u.email}</p><p class="small muted">Member since ${fmtDay(u.created_at)}</p></section>
          <form class="panel" method="post" action="/app/account/delete" data-confirm="Delete your account, all sites and scans? This cannot be undone.">${csrfField(ctx.csrf)}
            <h2>Delete account</h2><p class="small">Removes your account, sites, scans and evidence logs. Cancel any paid subscription first.</p>
            <div class="field"><label for="confirm-email">Type your email to confirm</label><input id="confirm-email" name="confirm" type="email" autocomplete="off"></div>
            <button class="btn small danger" type="submit">Delete my account</button></form>
        </div>
      </div>
    </div>`,
  );
}

export function billingPage(ctx: PageCtx & { user: User }, interval: 'month' | 'year', status = ''): string {
  const u = ctx.user;
  const plan = planFor(u);
  return layout(
    { ...ctx, title: 'Plan and billing', current: '/app/billing', noindex: true },
    html`<div class="wrap app-main">
      <div class="page-title"><h1>Plan and billing</h1></div>
      ${status === 'success' ? html`<p class="notice good" role="status">Thanks. Your plan updates as soon as Stripe confirms the payment, usually within seconds.</p>` : ''}
      ${status === 'cancelled' ? html`<p class="notice" role="status">Checkout cancelled. Nothing was charged.</p>` : ''}
      ${!billingEnabled() ? html`<p class="notice">Development mode: Stripe is not configured, so choosing a plan switches it immediately without payment.</p>` : ''}
      <p>Current plan: <strong>${plan.name}</strong>${u.plan !== 'free' && plan.id === 'free' ? html` <span class="error-text">(subscription ${u.plan_status}: free limits apply)</span>` : ''}</p>
      ${u.stripe_customer_id && billingEnabled() ? html`<form method="post" action="/billing/portal">${csrfField(ctx.csrf)}<button class="btn ghost" type="submit">Manage payment, invoices or cancel</button></form>` : ''}
      <p><a href="/app/billing${interval === 'year' ? '' : '?interval=year'}">${interval === 'year' ? 'Show monthly prices' : 'Show annual prices (two months free)'}</a></p>
      ${priceList({ csrf: ctx.csrf, signedIn: true, currentPlan: plan.id, interval })}
    </div>`,
  );
}

export function statementForm(ctx: PageCtx & { user: User }, site: Site, input: StatementInput, preview: Statement | null): string {
  return layout(
    { ...ctx, title: `Statement for ${site.name}`, noindex: true },
    html`<div class="wrap app-main">
      <p class="crumbs"><a href="/app">Dashboard</a> / <a href="/app/sites/${site.id}">${site.name}</a> / Accessibility statement</p>
      <div class="page-title"><h1>Accessibility statement</h1></div>
      <p class="notice">A draft built from the EU model statement and the European Accessibility Act’s information requirements, prefilled from the latest scan. Your client must review it and confirm the facts. It is not legal advice.</p>
      <div class="grid-2">
        <form class="panel" method="post" action="/app/sites/${site.id}/statement" novalidate>${csrfField(ctx.csrf)}
          <div class="field"><label for="lang">Language</label><select id="lang" name="lang">${LANGS.map((l) => html`<option value="${l}"${input.lang === l ? ' selected' : ''}>${LANG_NAMES[l]}</option>`)}</select></div>
          <div class="field"><label for="orgName">Organisation name</label><input id="orgName" name="orgName" type="text" maxlength="120" value="${input.orgName}" required></div>
          <div class="field"><label for="siteUrl">Website</label><input id="siteUrl" name="siteUrl" type="url" value="${input.siteUrl}" required></div>
          <div class="field"><label for="serviceDescription">What the service is (EAA Annex V)</label><p class="hint" id="sd-hint">Plain language: what visitors can do on the site.</p><textarea id="serviceDescription" name="serviceDescription" aria-describedby="sd-hint" maxlength="1200">${input.serviceDescription}</textarea></div>
          <fieldset><legend>Conformance status</legend>
            ${(['partial', 'non', 'full'] as const).map((c) => html`<div class="choice"><input type="radio" id="c-${c}" name="conformance" value="${c}"${input.conformance === c ? ' checked' : ''}><label for="c-${c}">${c === 'partial' ? 'Partially conformant' : c === 'non' ? 'Not conformant' : 'Fully conformant (only after a manual audit)'}</label></div>`)}
          </fieldset>
          <div class="field"><label for="extraLimitations">Other known limitations</label><p class="hint" id="el-hint">One per line. Issues from the latest scan are added automatically.</p><textarea id="extraLimitations" name="extraLimitations" aria-describedby="el-hint" maxlength="2000">${input.extraLimitations}</textarea></div>
          <div class="field"><label for="contactEmail">Contact email</label><input id="contactEmail" name="contactEmail" type="email" value="${input.contactEmail}" required></div>
          <div class="field"><label for="contactPhone">Contact phone (optional)</label><input id="contactPhone" name="contactPhone" type="text" maxlength="40" value="${input.contactPhone}"></div>
          <div class="field"><label for="responseDays">Reply within (business days)</label><input id="responseDays" name="responseDays" type="number" min="1" max="30" value="${input.responseDays}"></div>
          <div class="field"><label for="authority">Enforcement authority (optional)</label><p class="hint" id="au-hint">For example the national market-surveillance authority for the client’s country.</p><input id="authority" name="authority" type="text" maxlength="200" aria-describedby="au-hint" value="${input.authority}"></div>
          <div class="field"><label for="preparedOn">Prepared on</label><input id="preparedOn" name="preparedOn" type="date" value="${input.preparedOn}"></div>
          <button class="btn" type="submit">Save and preview</button>
        </form>
        <div>
          ${preview
            ? html`<div class="statement" lang="${preview.lang}">${renderStatement(preview)}</div>
                <div class="panel no-print"><h2>Publish it</h2>
                  <div class="field"><label for="hosted">Hosted page your client can link to from the footer</label><input id="hosted" type="text" readonly value="${config.baseUrl}/r/${site.share_token}/statement?lang=${preview.lang}"></div>
                  <button class="btn small ghost" type="button" data-copy="#hosted" hidden>Copy link</button>
                  <div class="field"><label for="plain">Or paste this text into the client’s site</label><textarea id="plain" rows="10" readonly>${statementPlain(preview)}</textarea></div>
                  <button class="btn small ghost" type="button" data-copy="#plain" hidden>Copy text</button>
                </div>`
            : html`<p class="empty">Fill in the form and save to see the statement.</p>`}
        </div>
      </div>
    </div>`,
  );
}

const statementPlain = (s: Statement) => statementToText(s);

export function renderStatement(s: Statement): SafeHtml {
  return html`<h1>${s.title}</h1>${s.sections.map(
    (sec) => html`${sec.heading ? html`<h2>${sec.heading}</h2>` : ''}${sec.paragraphs.map((p) => html`<p>${p}</p>`)}${sec.list ? html`<ul>${sec.list.map((li) => html`<li>${li}</li>`)}</ul>` : ''}`,
  )}`;
}

// ---- White-label share pages ------------------------------------------------

function brandHeader(owner: User, whiteLabel: boolean): SafeHtml {
  const name = owner.brand_name || owner.name || '';
  const logo = whiteLabel ? safeUrl(owner.brand_logo_url) : '';
  return html`<div class="report-head">
    ${logo ? html`<img src="${logo}" alt="${name || 'Agency logo'}">` : html`<span class="agency">${name || config.appName}</span>`}
    <span class="mono small">Accessibility report</span>
  </div>`;
}

export function shareReportPage(ctx: PageCtx, owner: User, site: Site, scan: Scan | undefined, findings: Finding[], pages: ScanPage[]): string {
  const plan = planFor(owner);
  const cta = owner.brand_cta_url && (owner.brand_cta_url.startsWith('mailto:') ? owner.brand_cta_url : safeUrl(owner.brand_cta_url));
  const by = owner.brand_name || owner.name;
  return layout(
    { ...ctx, title: `Accessibility report: ${site.name}`, bare: true, noindex: true, extraCss: [`/r/${site.share_token}/brand.css`] },
    html`<div class="wrap app-main">
      ${brandHeader(owner, plan.whiteLabel)}
      <h1>${site.name}</h1>
      <p class="mono small">${site.url}${scan ? ` · scanned ${fmtDay(scan.finished_at)}` : ''}${by ? ` · prepared by ${by}` : ''}</p>
      ${site.kind === 'prospect' && cta ? html`<p class="notice"><strong>Want help fixing these?</strong> <a class="btn small" href="${cta}">Book a call${by ? ` with ${by}` : ''}</a></p>` : ''}
      ${scan
        ? html`${summaryStats(scan, findings, pages)}${coverageNote}${effortLine(findings)}
            <button class="btn ghost no-print" type="button" data-print hidden>Print or save as PDF</button>
            <h2>Issues</h2>${findingsList(findings)}${pagesTable(pages)}`
        : html`<p class="empty">The first scan has not finished yet. Check back in a few minutes.</p>`}
      <p class="small muted">Automated checks with axe-core rules for WCAG 2.2 A and AA. This report is not a certificate of compliance and is not legal advice.${plan.whiteLabel ? '' : html` Report by <a href="${config.baseUrl}">${config.appName}</a>.`}</p>
    </div>`,
  );
}

export function shareStatementPage(ctx: PageCtx, s: Statement): string {
  return layout({ ...ctx, title: s.title, bare: true, lang: s.lang }, html`<div class="wrap app-main"><div class="statement">${renderStatement(s)}</div></div>`);
}
