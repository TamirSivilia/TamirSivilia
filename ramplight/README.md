# Ramplight

Accessibility prospecting, monitoring and white-label reporting for web agencies.

An agency scans a prospect's site and sends a branded report (and gets an email when the prospect opens it), scans and monitors its clients' sites, hands developers plain-language fixes with code and platform notes, and gives clients white-label reports and EU accessibility statement drafts in six languages. It never claims a site is "compliant".

**Why this business:** see [docs/RESEARCH.md](docs/RESEARCH.md) (22 opportunities ranked, evidence and sources) and [docs/STRATEGY.md](docs/STRATEGY.md) (positioning, six-perspective red team, failure modes).

## Run it locally

```bash
npm install                      # Node >= 22.18 (runs TypeScript natively, no build step)
npm run dev                      # http://localhost:3000
```

Chromium: set `CHROMIUM_PATH`, or run `npx playwright install chromium` once (playwright-core 1.63.0). To scan sites on your own machine during development, set `SCANNER_ALLOW_PRIVATE=1` (never in production). Without Stripe keys, choosing a plan switches it instantly (development mode); without `RESEND_API_KEY`, emails are printed to the console.

## Test

```bash
npm test          # 26 tests: unit, real-browser scans of fixture sites, HTTP flows, Stripe webhooks, axe on our own pages
npm run typecheck
```

## Layout

| Path | What |
|---|---|
| `src/scanner.ts` | Crawl (links + sitemap), headless Chromium, axe-core WCAG 2.2 A/AA |
| `src/netguard.ts` | SSRF guard: all browser traffic refetched through a connect-time-validated client |
| `src/jobs.ts` | SQLite-backed scan queue, worker, monitoring scheduler, issue diffing, alerts |
| `src/rules.ts` | Plain-language fix guidance per rule, with platform notes |
| `src/statement.ts` | Accessibility statements in EN/DE/FR/ES/NL/IT |
| `src/billing.ts` | Stripe Checkout, Billing Portal, verified idempotent webhooks |
| `src/app.ts` | Routes, CSRF, security headers, rate limits, plan limits |
| `src/views/` | Server-rendered HTML with an auto-escaping template tag |
| `docs/` | Research, strategy, revenue model, go-to-market, marketing copy, deployment, security, execution log |

## Deploy

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). The Docker image was built and run successfully; it has not been deployed to a public host.

## Status

Working v1, tested locally. Not yet validated with paying customers. Next actions: [docs/EXECUTION_LOG.md](docs/EXECUTION_LOG.md).
