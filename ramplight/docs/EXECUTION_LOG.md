# Execution log

Persistent record of what was done, decided, tested and left open. Newest session first.

## Session 1: 2026-12-19 (overnight, autonomous)

### Research findings (sources in RESEARCH.md)
- US website-accessibility lawsuits: >3,000 federal in 2025 (+27%); UsableNet projects ~6,176 federal+state for 2026; about two thirds target companies under $50M revenue.
- EAA in force since 28 June 2025; first public fines (Czech, €800–€1,000) were for missing accessibility statements; German warning letters to shops.
- WebAIM Million 2026: 95.9% of top home pages have detectable WCAG failures; the same six failure types for seven years.
- FTC ordered accessiBe to pay $1M (Jan/Apr 2025) for "makes any site compliant" claims; 1,000+ sites with overlays sued in 2024.
- ~203,000 US web-design businesses, avg 4.4 employees; agencies already sell accessibility retainers at $89–$725/month per client.
- **Disconfirming evidence that changed the plan:** "AccessProof" already sells scanner + EAA statement for $19/month, and several $19–$69 scanners exist. The plain SMB scanner was rejected as commoditized; the product pivoted to the agency sales-and-delivery loop.

### Decisions
| Decision | Evidence / reason |
|---|---|
| Accessibility for **agencies**, not SMB owners | Commoditized SMB scanners; agencies have many sites, budget, and an existing retainer offer to attach to |
| Prospect reports as the wedge | No competitor found built around the agency's sales loop |
| Never claim compliance; no overlay | FTC accessiBe order; trust gap is a selling point |
| Pricing $49 / $149 / $349 | Anchored to agency retainer revenue ($89–$725/client) and the closest agency tool ($199/50 domains) |
| Server-rendered Node + SQLite, no build step | Smallest reliable stack for one person; Postgres path documented |
| Route all browser traffic through our own fetcher | Only robust way to stop SSRF/DNS rebinding in a URL-scanning product |

### Rejected opportunities
See RESEARCH.md §2. Runner-up: COI tracking for small property managers (real pain, but free-tier competitors, sales-led channel, needs paid OCR/AI).

### Built
- Scanner (Playwright + axe-core 4.14, WCAG 2.0/2.1/2.2 A+AA), crawler (links + robots/sitemaps, same-site, tracking-param stripping), scoring and grades, effort estimate.
- SSRF guard with connect-time DNS validation; all browser requests refetched through it; size/time budgets.
- Accounts (scrypt, hashed session tokens, reset flow), CSRF, rate limits, CSP and security headers, tenant isolation.
- Dashboard with onboarding checklist, client sites and prospects, plan limits, site pages with issue status (open/fixed/regressed), evidence log + CSV export, scan history, monitoring scheduler with regression emails.
- Email confirmation on signup; alerts only go to confirmed addresses (added in the improvement pass).
- Prospect report view tracking with a once-a-day "prospect opened your report" email (added in the improvement pass).
- White-label share pages with brand CSS, booking CTA for prospects, print-to-PDF.
- Accessibility statement generator in six languages, hosted statement page.
- Stripe Checkout, Billing Portal, verified idempotent webhooks, monthly and yearly prices; development mode without keys.
- Landing page, pricing, legal templates (privacy, terms, own accessibility statement).
- Docker image (Playwright base, non-root, health check, production config guard).

### Test results (all run in this session)
- `npm test`: **27/27 pass** (unit, real-browser scans, HTTP flows, Stripe webhooks, scheduler, view alerts, axe on own pages at 1280px and 360px).
- `tsc --noEmit`: clean.
- Own pages: 0 axe WCAG 2.2 A/AA violations on 9 pages at 1280px and 360px, no horizontal overflow (after fixing 3 real issues the test found: grid overflow at 360px, wrapping price rows, keyboard access to scrollable tables).
- Bugs found by tests and fixed: `ftp://` input was rewritten into an https URL instead of being refused; hero CTA below the fold; "4.5:1" statement rendered tiny (CSS specificity).
- Docker: image built; refuses to start with unsafe production config; health check OK; real scan completed inside the container as `pwuser` on Node 24.
- Performance: ~0.75 s per small page measured; 3–6 s assumed for real sites.

### Remaining risks
1. **No customer validation.** Willingness to pay is inferred from competitor pricing and agency retainer pricing, not from conversations. Highest-priority risk.
2. Name "Ramplight" not trademark-checked; "RAMP" is an Accessible Web product name.
3. Daily full-site monitoring is costly at Studio scale (DEPLOYMENT.md capacity table).
4. No 2FA yet; rate limits are per-process (SECURITY.md).
5. Statement translations (DE/FR/ES/NL/IT) were written by the builder, not reviewed by native speakers or lawyers.
6. Legal pages are templates; company details are placeholders.
7. Automated checks miss many issues; customers may still expect certainty.

### Revenue projections (REVENUE_MODEL.md, base case)
$1k cumulative by month 2 · $10k by month 5 · $100k by month 13 · $1M by month 30 (~700 customers, ~$84k MRR). Slow case: months 3 / 7 / 16 / 40.

### Deployment readiness
Code, image and docs are ready. Blocked only on owner actions: domain, hosting account, Stripe account and prices, email provider, legal details.

### Next executable actions (in order)
**Owner (needs accounts, money or a signature):**
1. Pick the final name; trademark and domain check.
2. Create Stripe account (test mode), the three prices and the webhook; Resend account with domain records.
3. Deploy (Fly.io steps in DEPLOYMENT.md); fill legal placeholders; have privacy/terms reviewed.
4. Start outbound: 15 personalised emails/day using `docs/marketing/outreach.md`; book 20 agency conversations in 3 weeks.

**Build (next session):**
1. Monthly client summary email the agency can forward (retention).
2. "Changed pages daily, full site weekly" monitoring to cut scan cost.
3. Affiliate/referral tracking (20% recurring).
4. SEO guide pages generated from `src/rules.ts`.
