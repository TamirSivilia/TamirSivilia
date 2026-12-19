# Research and opportunity selection

Research date: 2026-12-19. Method: desk research (web search over industry reports, regulators, vendor pricing pages, review sites, practitioner forums). **No customer interviews have been done yet.** Every claim below is either sourced (see the list at the end) or marked as reasoning. Vendor-authored statistics are flagged because the vendors sell into these markets.

## 1. Opportunity long list (22 ideas)

Scores are 1–5 (5 = best). CAC: 5 = cheap to acquire customers. Feasible: can a credible v1 be built and tested in this environment without paid APIs.

| # | Opportunity | Revenue | Speed | Scale | Moat | CAC | Feasible | Total | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Accessibility prospecting + delivery platform for web agencies** | 4 | 4 | 4 | 3 | 4 | 5 | **24** | **Selected** |
| 2 | COI (certificate of insurance) tracking for small property managers / GCs | 4 | 3 | 4 | 3 | 2 | 3 | 19 | Runner-up |
| 3 | Self-serve accessibility scanner + statement for SMB shops | 3 | 5 | 4 | 1 | 3 | 5 | 21 | Rejected: commoditized |
| 4 | ADA demand-letter "response kit" for small businesses | 4 | 4 | 3 | 2 | 3 | 4 | 20 | Folded into #1 as a feature (evidence log) |
| 5 | VPAT / ACR generator for small SaaS selling to US public sector | 3 | 3 | 3 | 3 | 3 | 4 | 19 | Expansion module for #1 |
| 6 | EU Pay Transparency Directive reporting for 100–250 employee firms | 5 | 2 | 4 | 3 | 2 | 2 | 18 | Revisit mid-2027 |
| 7 | HTS / tariff classification assistant for small importers | 4 | 2 | 4 | 2 | 3 | 2 | 17 | Rejected |
| 8 | DMARC monitoring for SMBs / MSPs | 3 | 4 | 4 | 1 | 2 | 5 | 19 | Rejected: free giants |
| 9 | EU AI Act literacy + AI-system inventory for SMEs | 3 | 3 | 3 | 2 | 2 | 4 | 17 | Rejected: rules in flux |
| 10 | Failed-payment (dunning) recovery for small SaaS | 3 | 3 | 4 | 1 | 3 | 3 | 17 | Rejected |
| 11 | AI review replies for local businesses | 2 | 4 | 4 | 1 | 2 | 3 | 16 | Rejected |
| 12 | Chargeback evidence automation for small merchants | 4 | 2 | 4 | 2 | 2 | 2 | 16 | Rejected |
| 13 | Contractor estimate / proposal generator | 2 | 4 | 3 | 1 | 2 | 4 | 16 | Rejected |
| 14 | Short-term-rental permit and rule tracker | 3 | 2 | 2 | 3 | 2 | 2 | 14 | Rejected |
| 15 | Website legal-policy generator | 2 | 5 | 4 | 1 | 2 | 5 | 19 | Rejected: saturated |
| 16 | Uptime / SSL / domain-expiry monitoring | 2 | 5 | 4 | 1 | 2 | 5 | 19 | Rejected: free tiers everywhere |
| 17 | Grant finder for small nonprofits | 2 | 2 | 3 | 2 | 3 | 2 | 14 | Rejected |
| 18 | Construction lien-waiver tracking | 3 | 2 | 3 | 2 | 2 | 3 | 15 | Rejected |
| 19 | Sales-tax nexus tracker for small e-commerce | 3 | 2 | 4 | 1 | 2 | 2 | 14 | Rejected |
| 20 | "SOC 2 lite" for micro-startups | 4 | 2 | 4 | 1 | 2 | 2 | 15 | Rejected |
| 21 | Restaurant allergen / menu-labeling compliance | 1 | 4 | 3 | 2 | 2 | 4 | 16 | Rejected |
| 22 | Generic agency client-reporting dashboards | 3 | 3 | 4 | 1 | 2 | 3 | 16 | Rejected |

## 2. Why each rejected idea lost

- **#3 SMB accessibility scanner.** The obvious version already exists at very low prices: "AccessProof" (Shopify app) sells WCAG 2.2 scanning plus an EAA accessibility statement in four languages for $19/month; "Accessibility Tracker" starts at $19/month; UserWay starts around $69/month; free tools (WAVE, Lighthouse, axe DevTools) set the floor at $0. A new entrant here competes on price against incumbents. *This was my first idea, and the evidence killed it.*
- **#2 COI tracking.** Real, expensive pain (expired certificates lead to denied claims), but Certificial offers a free tier and a $49 tier, the buyer is reached through slow sales-led channels, and real differentiation needs document OCR/AI extraction, which needs paid APIs. Strong runner-up; worth a second look later.
- **#4 Demand-letter kit.** High willingness to pay (pre-suit settlements reported in the $5k–$25k range, unverified), but a product that tells a defendant what to do drifts toward legal advice. Kept as a feature: a dated, exportable evidence log of monitoring and fixes, which is useful to a lawyer and is not advice.
- **#6 Pay transparency.** Big, regulation-driven, but only 4 of 27 EU member states had transposed the directive by the June 2026 deadline, first reports for most employers fall in 2027–2028, it handles sensitive payroll data, and it is enterprise sales. Timing is wrong for a fast start.
- **#7 HTS classification.** The importer of record stays liable for errors, so a wrong answer is costly; competitors already sell at $39–$99/month; it needs AI plus maintained tariff data.
- **#8 DMARC.** Cloudflare, Postmark and others give DMARC reporting away; EasyDMARC, dmarcian and Valimail own the paid tier.
- **#9 AI Act.** Obligations and dates keep moving; urgency for SMEs is low.
- **#10–#22.** Each faces a dominant incumbent or a bundled feature (Stripe Smart Retries, Jobber and Housecall Pro, Termly and iubenda, UptimeRobot, Instrumentl, Levelset/Procore, Avalara/TaxJar, Vanta/Drata, Chargeflow/Justt, AgencyAnalytics), or low willingness to pay.

## 3. Evidence for the selected market (web accessibility)

**Demand is legally forced and growing.**
- More than 3,000 website-accessibility lawsuits were filed in US federal court in 2025, up 27% from 2024 (Seyfarth Shaw, via syndicated coverage). EcomBack counted 2,014 website suits in H1 2025 across all courts (+37%). UsableNet projects about 6,176 federal and state website/app suits for 2026.
- Small companies are the main targets: about two thirds of suits tracked by UsableNet in mid-2025 hit companies with under $50M revenue; Clym reports nearly 70% targeted e-commerce.
- The European Accessibility Act has applied since 28 June 2025. Enforcement is mostly soft so far, but the first public fines (Czech ČOI, €800–€1,000) were for **missing accessibility statements**, and German law firms send competition-law warning letters to online shops.

**The problem is widespread and the failures are predictable.**
- WebAIM Million 2026: 95.9% of the top 1,000,000 home pages have detectable WCAG 2 failures. The same six failure types have led for seven years: low-contrast text, missing alt text, missing form labels, empty links, empty buttons, missing page language. These are all machine-detectable, which is what makes an automated product useful.

**The market has a trust gap.**
- In January 2025 the FTC ordered accessiBe to pay $1M for claiming its overlay widget could make any site WCAG compliant (final order April 2025). UsableNet reports over 1,000 companies that had an overlay widget were sued in 2024 anyway. Buyers who were burned want real fixes and honest claims.

**Agencies are the efficient channel.**
- About 203,000 web-design businesses operate in the US, averaging 4.4 employees (IBISWorld 2025, via Clutch).
- Agencies already sell accessibility as recurring revenue: published plans run from about $89/month (monitoring) to $360–$725/month (monitoring plus remediation hours); one-off audits are $1,250–$2,750.
- The tooling built for agencies is thin. The closest offer found is a white-label "Studio" plan at $199/month for up to 50 domains. None found combines **prospecting** (a branded risk report that helps the agency win a new client) with delivery and monitoring.

**Honest limit.** Automated testing finds a share of issues, not all of them. Deque's own study (on its own data) found 57% of issue *volume* is covered by automation; by WCAG success criterion, the common estimate is 20–40%. The product must say this plainly and never claim "compliance". After the accessiBe order, that honesty is also a selling point.

## 4. Sources

- Lawsuit statistics: [Stacker / AOL: lawsuits rose 37% in 2025](https://www.aol.com/articles/accessibility-lawsuits-rose-37-2025-183007793.html), [Stacker: smaller businesses are frequent targets](https://stacker.com/stories/small-business/website-accessibility-lawsuits-are-rising-and-smaller-businesses-are), [Clym: lawsuits 2025 small business](https://www.clym.io/blog/accessibility-lawsuits-2025-small-business-websites)
- EAA enforcement: [Deque: early signs of EAA enforcement](https://www.deque.com/blog/early-signs-of-eaa-enforcement-across-europe/), [Taylor Wessing: the EAA takes shape](https://www.taylorwessing.com/en/insights-and-events/insights/2026/03/the-eaa-takes-shape), [Level Access: EAA compliance in 2026](https://www.levelaccess.com/blog/eaa-compliance-in-2026-how-enforcement-has-evolved-and-what-to-expect-next/), [AbilityNet: EAA monitoring](https://abilitynet.org.uk/news-blogs/eaa-monitoring-story-so-far)
- EAA Annex V text: [legislation.gov.uk, Directive 2019/882 Annex V](https://www.legislation.gov.uk/eudr/2019/882/annex/V/data.pdf), [iubenda statement guide](https://www.iubenda.com/en/help/181644-european-accessibility-act-eaa-accessibility-statement-guide-template)
- FTC and overlays: [FTC press release, Jan 2025](https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-order-requires-online-marketer-pay-1-million-deceptive-claims-its-ai-product-could-make-websites), [FTC final order, Apr 2025](https://ftc.gov/news-events/news/press-releases/2025/04/ftc-approves-final-order-requiring-accessibe-pay-1-million), [Adrian Roselli commentary](https://adrianroselli.com/2025/01/ftc-catches-up-to-accessibe.html)
- Failure patterns: [WebAIM Million](https://webaim.org/projects/million/), [Deque automated coverage study](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues)
- Competitor pricing: [AccessProof Shopify app](https://apps.shopify.com/accessproof-1), [Accessible.org monitoring pricing](https://accessible.org/monthly-accessibility-scanner-monitoring-pricing/), [Software Advice: small-business accessibility tools](https://softwareadvice.com/website-accessibility/small-business), [AccessibilityChecker.org agency page](https://www.accessibilitychecker.org/businesses/agency/), [Accessible Web RAMP](https://accessibleweb.com)
- Agency retainers: [Equalize Digital: maintenance plans for agencies](https://equalizedigital.com/accessibility-maintenance-plans-why-agencies-should-offer-them/), [CyberOptik pricing guide](https://www.cyberoptik.net/pricing-guide/ada-compliance), [WebFX ADA pricing](https://www.webfx.com/web-development/pricing/ada-compliance)
- Agency counts: [IBISWorld: web design services, number of businesses](https://www.ibisworld.com/industry-statistics/number-of-businesses/web-design-services-united-states), [Clutch: state of web design](https://clutch.co/resources/state-of-web-design)
- Demand letters: [BOIA: steps after a demand letter](https://www.boia.org/blog/steps-to-take-after-receiving-an-ada-website-demand-letter), [NFIB: responding to ADA lawsuits (PDF)](https://www.nfib.com/wp-content/uploads/2025/05/Responding-to-ADA-Lawsuits-Final.pdf)
- Runner-up and rejected ideas: [BiggerPockets COI thread](https://www.biggerpockets.com/posts/7328789), [Certificial on G2](https://www.g2.com/products/certificial/reviews), [Microsoft sender requirements](https://techcommunity.microsoft.com/blog/microsoftdefenderforoffice365blog/strengthening-email-ecosystem/4399730), [Morgan Lewis: pay transparency deadline passed](https://www.morganlewis.com/pubs/2026/06/eu-pay-transparency-directive-the-deadline-for-transposition-has-passed-what-now), [HTS tools for small importers](https://beancount.io/blog/2026/05/10/hts-codes-tariff-classification-small-importers-2026-importer-of-record-liability-customs-broker-guide)
