# Strategy: Ramplight

> Working name. Before launch, run a trademark and domain check (an Accessible Web product is named "RAMP"; see Risks).

**One line:** Ramplight helps web agencies win, deliver and keep accessibility work: a branded risk report that opens a sales conversation, automated WCAG monitoring across every client site, fix instructions a junior developer can follow, and white-label reports and EU accessibility statements for clients.

## Who pays, why, how much

| Question | Answer |
|---|---|
| Who pays | Small web agencies and freelancers (1–20 people) who build or maintain sites for SMB clients, US and EU first. |
| Why | 1. **New revenue**: accessibility retainers at $89–$725/month per client are an established offer, and agencies need a cheap way to deliver them. 2. **Sales**: a prospect's risk report is a reason to send a cold email that isn't spam. 3. **Liability**: agencies get blamed when a client is sued over a site they built. |
| How much | Freelancer $49/mo (5 sites), Agency $149/mo (25 sites), Studio $349/mo (75 sites). Annual = 2 months free. One retained client at $150/month pays for the Agency plan. |
| Why us over competitors | Cheap scanners serve the site owner. Enterprise tools (Siteimprove, Level Access, Deque) are priced for in-house teams. Ramplight is the only one found that is built around the agency's **sales loop** (prospect snapshot → proposal → retainer), not only around compliance. |

## Positioning rules (non-negotiable)

1. Never claim a site is "compliant", "ADA compliant" or "certified". The FTC fined accessiBe $1M for that. Say: "finds the machine-detectable issues (about half by volume) and tracks your fixes".
2. No overlay widget. We fix the source, not paper over it.
3. Every report says what an automated scan cannot check and recommends manual testing for high-risk flows (checkout, login, forms).
4. Accessibility statements are drafts for the client to review, not legal advice.

## Red team: six perspectives

### 1. Skeptical VC
- *"Scanning is a commodity: axe-core is open source, Lighthouse is free."* True, so the scan isn't the product. The product is the agency workflow around it: multi-client portfolio, white-label output, prospect reports, regression alerts, and an evidence trail. Those are what agencies pay $199/month for today from thinner tools.
- *"Small agencies churn and are price-sensitive."* Partly true. Mitigation: the tool is attached to the agency's own recurring revenue. If they bill a client $150/month for monitoring, cancelling Ramplight cancels that revenue. Annual plans and per-site pricing anchor this.
- *"Where's the $1M?"* About 560 customers at $149/month ARPU. That is 0.28% of US web-design businesses alone. Hard but not heroic; see REVENUE_MODEL.md.
- **Unresolved:** no validated willingness to pay yet. First task after launch: 20 agency conversations and 10 paid pilots before any further build.

### 2. Demanding paying customer (agency owner)
- *"I don't have time to learn accessibility."* Every issue has plain-English text, who it affects, a copy-paste fix and platform hints (WordPress, Shopify, Webflow, Wix).
- *"My client will ask whether they're compliant."* The client report answers honestly and lists what is not covered. The agency is positioned as the expert, not the tool.
- *"I need my own branding."* Logo, agency name and accent colour on every shared report and statement. No Ramplight branding on client-facing pages in paid plans.
- *"Will it catch problems after a client edits their site?"* Scheduled rescans with emails when new issues appear.

### 3. Senior software engineer
- *"Headless Chrome is heavy."* One browser per worker, pages scanned sequentially, hard caps on pages, time and page size; job queue in the database so a crash loses nothing. Horizontal scale = more worker processes.
- *"SQLite in production?"* Fine for the first few hundred customers in WAL mode on one machine; the data layer is one module, so moving to Postgres is contained. Documented in DEPLOYMENT.md.
- *"Tests?"* Unit tests for scoring, escaping, SSRF guard, webhook signatures, statements; integration tests that scan local fixture pages with known violations and drive the full HTTP flow.

### 4. Cybersecurity specialist
- *"You fetch arbitrary user-supplied URLs: classic SSRF."* Biggest real risk. Controls: http/https only, ports 80/443, DNS resolution checked against private, loopback, link-local and cloud-metadata ranges, every browser request re-checked by a route interceptor, redirects re-validated, no credentials sent. Remaining gap: DNS rebinding between our check and Chromium's own lookup; production must run the scanner with egress firewall rules that block private ranges (documented in SECURITY.md).
- *"Stored XSS: you render other people's HTML snippets."* All output goes through an auto-escaping template tag; tests prove escaping. Strict Content-Security-Policy with no inline script.
- *"Auth."* scrypt password hashing, 32-byte random session tokens stored only as SHA-256 hashes, HttpOnly + SameSite=Lax + Secure cookies, CSRF tokens on every form, rate limits on login, signup and free scans, constant-time comparisons.
- *"Payments."* Stripe Checkout hosted page (no card data touches us); webhook signatures verified with timestamp tolerance; plan changes only from verified webhooks.

### 5. Growth marketing expert
- *"Who finds you?"* Three channels, in order: (1) direct outreach to agencies, with a free scan of one of their own client sites attached; (2) the free public scanner as an SEO and word-of-mouth magnet ("check your site for the six most common lawsuit-cited failures"); (3) partnerships with WordPress and Webflow agency communities and hosting resellers.
- *"What's the aha moment?"* Agency adds 5 client sites → sees a portfolio risk table in 3 minutes → sends one white-label report to a client. Onboarding pushes exactly that.
- *"Retention?"* Monthly client reports that the agency forwards, regression alerts, and the evidence log that grows more valuable every month.

### 6. Competing business owner (e.g. an incumbent scanner)
- *"We'll add an agency plan."* Some have. The defence is speed and focus: prospecting, proposal, white-label statements in six languages and fix instructions written for juniors are workflow depth that general tools add slowly.
- *"We'll undercut on price."* Our price is justified against the agency's revenue, not against other scanners. Freelancer tier keeps the entry cheap.

## Why it might fail (and what would tell us early)

| Failure mode | Early signal | Response |
|---|---|---|
| Agencies don't want to sell accessibility | <10% reply rate on outreach with a free client scan | Pivot to selling direct to SMB shops via Shopify / WordPress plugins |
| They want it but won't pay $149 | Pilots stall at the price step | Usage-based pricing per site ($6/site/month) |
| Automated scan seen as too shallow | Customers ask for manual audits | Partner with freelance auditors; take a referral margin |
| Legal climate cools (lawsuit volume drops) | Fewer inbound scans | EAA in the EU keeps rising; shift marketing to EU agencies |
| Name / trademark conflict | Trademark search | Rename before buying a domain; name lives in one config value |

## Product scope for v1 (built this session)

1. Free public scan (one page, no account) with a shareable result.
2. Accounts, sessions, password reset.
3. Client sites: multi-page crawl (sitemap plus links), WCAG 2.2 A/AA via axe-core, score, issues grouped by rule, fix guidance.
4. Issue tracking across scans: new, still open, fixed. Dated evidence log.
5. Prospect snapshots: scan a prospect's site, get a branded share link to send.
6. White-label share links for client reports.
7. EU/US accessibility statement generator (EN, DE, FR, ES, NL, IT).
8. Scheduled monitoring with regression emails.
9. Plans, limits, Stripe Checkout, billing portal, webhooks.

Not in v1: manual-audit workflow, PDF rendering service (browser print-to-PDF is used), team seats, VPAT/ACR generator (planned module), API.
