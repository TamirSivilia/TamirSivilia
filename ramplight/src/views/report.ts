// Report rendering shared by the free scan, the agency app and white-label share pages.

import type { Finding, Issue, Scan, ScanPage } from '../db.ts';
import { html } from '../html.ts';
import type { SafeHtml } from '../html.ts';
import { guideFor } from '../rules.ts';
import { estimateFixHours, grade } from '../scoring.ts';
import { fmtDate } from './layout.ts';

export function scoreBadge(score: number | null, big = false): SafeHtml {
  return html`<span class="score${big ? ' big' : ''}"><span>${score ?? '–'}</span><span class="g" aria-label="Grade ${grade(score)}">${grade(score)}</span></span>`;
}

function wcagRefs(tags: string): string {
  // axe tags like "wcag143" → "1.4.3"
  const refs = tags
    .split(',')
    .map((t) => t.match(/^wcag(\d)(\d)(\d+)$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .map((m) => `${m[1]}.${m[2]}.${m[3]}`);
  return [...new Set(refs)].join(', ');
}

export function summaryStats(scan: Scan, findings: Finding[], pages: ScanPage[]): SafeHtml {
  const elements = findings.reduce((n, f) => n + f.node_count, 0);
  const severe = findings.filter((f) => f.impact === 'critical' || f.impact === 'serious').length;
  const ok = pages.filter((p) => !p.error).length;
  return html`<div class="stats" role="group" aria-label="Scan summary">
    <div><p class="label">Score</p>${scoreBadge(scan.score, true)}</div>
    <div><p class="label">Issue types</p><p class="v">${findings.length}</p><p class="small muted">${severe} critical or serious</p></div>
    <div><p class="label">Failing elements</p><p class="v">${elements}</p></div>
    <div><p class="label">Pages checked</p><p class="v">${ok}</p><p class="small muted">${fmtDate(scan.finished_at)}</p></div>
  </div>`;
}

export interface FindingsOptions {
  issues?: Map<string, Issue>;
  showSamples?: boolean;
  headingLevel?: 2 | 3;
}

export function findingsList(findings: Finding[], opts: FindingsOptions = {}): SafeHtml {
  if (findings.length === 0) {
    return html`<div class="notice good"><p><strong>No machine-detectable WCAG 2.2 A/AA failures on the pages checked.</strong> That is a good sign, not proof of conformance: keyboard use, screen-reader flow, captions and content clarity still need a manual check.</p></div>`;
  }
  return html`${findings.map((f, i) => {
    const g = guideFor(f.rule_id);
    const samples = JSON.parse(f.samples_json) as { url: string; target: string; html: string; summary: string }[];
    const issue = opts.issues?.get(f.rule_id);
    const refs = wcagRefs(f.tags);
    return html`<article class="issue" aria-labelledby="f-${i}">
      <header>
        <span class="mono">${String(i + 1).padStart(2, '0')}</span>
        <h3 id="f-${i}">${g?.title ?? f.help}</h3>
        <span class="tag ${f.impact ?? 'moderate'}">${f.impact ?? 'moderate'}</span>
        ${g?.frequent ? html`<span class="tag frequent" title="One of the six most common failures in the WebAIM Million">Common in complaints</span>` : ''}
        ${issue ? html`<span class="tag ${issue.status}">${issue.status}</span>` : ''}
      </header>
      <div class="body">
        <p class="mono small">${f.node_count} element${f.node_count === 1 ? '' : 's'} on ${f.page_count} page${f.page_count === 1 ? '' : 's'}${refs ? ` · WCAG ${refs}` : ''} · rule ${f.rule_id}</p>
        ${g ? html`<p><strong>Who it affects.</strong> ${g.who}</p><p><strong>How to fix.</strong> ${g.fix}</p>` : html`<p>${f.help}</p>`}
      </div>
      ${g?.before || g?.after
        ? html`<details><summary>Code example</summary><div class="codepair">
            ${g.before ? html`<div><p class="label">Before</p><pre><code>${g.before}</code></pre></div>` : ''}
            ${g.after ? html`<div><p class="label">After</p><pre><code>${g.after}</code></pre></div>` : ''}
          </div></details>`
        : ''}
      ${g?.platforms
        ? html`<details><summary>Platform notes</summary><div><dl>${Object.entries(g.platforms).map(([k, v]) => html`<dt><strong>${k}</strong></dt><dd>${v}</dd>`)}</dl></div></details>`
        : ''}
      ${opts.showSamples !== false && samples.length
        ? html`<details><summary>Where it was found (${samples.length} example${samples.length === 1 ? '' : 's'})</summary><div>
            ${samples.map((s) => html`<p class="mono small">${s.url}<br>${s.target}</p><pre><code>${s.html}</code></pre>`)}
          </div></details>`
        : ''}
      <details><summary>Technical reference</summary><div><p>${f.help}. <a href="${f.help_url}" rel="noopener noreferrer">Deque University: ${f.rule_id}</a></p></div></details>
    </article>`;
  })}`;
}

export function pagesTable(pages: ScanPage[]): SafeHtml {
  return html`<div class="table-wrap" role="region" aria-label="Pages checked" tabindex="0"><table>
    <caption>Pages checked</caption>
    <thead><tr><th scope="col">Page</th><th scope="col" class="num">Score</th><th scope="col" class="num">Failing elements</th><th scope="col" class="num">Needs review</th></tr></thead>
    <tbody>${pages.map(
      (p) => html`<tr><th scope="row"><span class="mono small">${p.url}</span>${p.title ? html`<br><span class="small muted">${p.title}</span>` : ''}${p.error ? html`<br><span class="error-text">${p.error}</span>` : ''}</th>
        <td class="num">${p.error ? '–' : p.score}</td><td class="num">${p.error ? '–' : p.violations}</td><td class="num">${p.error ? '–' : p.needs_review}</td></tr>`,
    )}</tbody>
  </table></div>`;
}

export function effortLine(findings: Finding[]): SafeHtml {
  if (!findings.length) return html``;
  const hours = estimateFixHours(findings.map((f) => ({ nodeCount: f.node_count, pageCount: f.page_count })));
  return html`<p class="muted small">Rough remediation effort for the issues found: about <strong>${hours} hour${hours === 1 ? '' : 's'}</strong> of developer time, assuming fixes go into the theme or templates once rather than page by page. Manual testing is extra.</p>`;
}

export const coverageNote = html`<p class="small muted">Automated testing finds a large share of accessibility problems, not all of them (Deque measured about 57% of issues by volume on its own audit data). It cannot judge whether alt text is meaningful, whether a checkout works by keyboard, or whether content is understandable. Treat this report as the starting point of an audit, not a certificate.</p>`;

export function scanProgress(scan: Scan): SafeHtml {
  const pct = scan.status === 'queued' ? 3 : Math.max(6, Math.round((scan.pages_scanned / Math.max(scan.pages_total, 1)) * 100));
  return html`<div class="panel" data-poll="/api/scan-status/${scan.public_token}">
    <h2>Scan in progress</h2>
    <p data-status role="status" aria-live="polite">${scan.status === 'queued' ? 'Waiting in the queue…' : `Scanning… ${scan.pages_scanned} page(s) done.`}</p>
    <progress max="100" value="${pct}" aria-label="Scan progress">${pct}%</progress>
    <p class="small muted">A single page takes about 10 seconds; a 50-page site a few minutes. This page updates by itself, or reload it.</p>
  </div>`;
}
