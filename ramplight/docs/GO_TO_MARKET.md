# Go-to-market and launch campaign

## Ideal first customer

A web agency or freelancer with **5–40 client sites on retainer or maintenance plans**, building on WordPress, Webflow or Shopify, in the US (ADA lawsuit pressure) or the EU (EAA). Owner-led, 1–15 people, already sells "care plans". They feel two pains: finding new clients, and clients asking "are we compliant?".

**Disqualify:** enterprise in-house teams (need Siteimprove/Level Access), agencies that don't maintain sites after launch, anyone wanting a "compliance badge".

## Positioning in one sentence

> Ramplight turns accessibility into billable work for agencies: a prospect report that starts conversations, fix guidance your developers can follow, and monitoring you can sell as a retainer, without the overlay-widget nonsense.

## Channels, in order

### 1. Founder-led outbound (weeks 1–8): the "scan their client" email
- Build a list of 300 agencies: Clutch, agency directories, Webflow Experts, WordPress VIP/agency partner lists, Shopify Partners directory. For each, pick **one site from their own portfolio page**.
- Scan that site, create a prospect report, send the agency the link with a short note (templates in `marketing/outreach.md`).
- Why it works: it shows the product on work they care about, and it is specific, not spam.
- **Law:** US B2B cold email is legal under CAN-SPAM with a real address and an opt-out. **Germany and Austria require prior consent for B2B cold email (UWG §7)**, and other EU countries are strict too: for EU agencies use LinkedIn messages, community posts and partners, not cold email.
- Volume: 15/day, personalised. Track in a spreadsheet: sent, replied, call, trial, paid.

### 2. The free scanner as a magnet (from day 1)
- `/` lets anyone scan a page free. Every result ends with "scan the whole site free".
- Content to rank: "WCAG 2.2 checklist for Webflow sites", "How to fix missing alt text in Shopify", "What the European Accessibility Act means for agencies", one page per common failure, using the guidance already written in `src/rules.ts`.

### 3. Communities and partners (from week 3)
- Post useful, non-promotional teardowns in agency communities (r/webdev, r/web_design, r/Wordpress, Webflow forum, Shopify Partners Slack, agency-owner Facebook groups). Follow each community's self-promotion rules.
- Partner offer for agency coaches, WordPress care-plan course creators and hosting resellers: 20% recurring affiliate commission (implement with Stripe coupons + a referral field at first; dedicated tool later).

### 4. Product Hunt / Hacker News "Show HN" (week 6–8, after 10 paying customers)
Launch once there are real customer quotes. Copy in `marketing/launch.md`.

## Funnel and targets (first 90 days)

| Stage | Target | Measure |
|---|---|---|
| Outbound emails sent | 900 | spreadsheet |
| Positive replies | 6% → 54 | spreadsheet |
| Calls or self-serve signups from outbound | 30 | `users` table |
| Activated (≥1 client site scanned + share link opened) | 60% | `scans`, share page views (add analytics) |
| Paid | 25–30% of activated | Stripe |
| Free-scanner signups | 5% of free scans | `leads`/`users` |

**Activation event:** an agency has scanned at least 3 client sites and opened one share link within 7 days. Onboarding (dashboard checklist + welcome email) pushes exactly this.

## Kill / pivot criteria (decide with data, at day 45)

- Positive reply rate < 3% after 300 personalised sends → the agency angle is wrong; test direct-to-merchant (Shopify app) or "accessibility for Webflow sites" niche.
- Activation > 50% but paid conversion < 10% → price or plan-limit problem; test $6/site usage pricing.
- People pay but churn > 10%/month by month 3 → value isn't recurring; push evidence log, monthly client report email, regression alerts.

## Retention and expansion

1. **Monthly client report email** (next build item): every client site gets an automatic month-end summary the agency can forward. This makes the agency look good every month.
2. **Regression alerts** (built): new issues trigger an email.
3. **Evidence log** (built): grows every month; leaving means losing the history.
4. **Expansion:** extra-site packs, manual-audit referrals, annual plans at checkout.

## 30-day launch campaign

| Week | Actions |
|---|---|
| 0 (prep) | Choose final name + domain, trademark check; deploy; Stripe live mode; Resend domain; fill legal details; scan 50 agency portfolio sites to warm up |
| 1 | 75 outbound emails (US agencies); 2 community teardown posts; record a 90-second Loom demo |
| 2 | 75 emails + follow-ups; publish 3 SEO guides; first 3–5 calls; offer the first 10 customers 50% off for 3 months in exchange for feedback and a quote |
| 3 | 75 emails + follow-ups; LinkedIn posting 3×/week (posts in `marketing/social.md`); approach 5 affiliate partners |
| 4 | 75 emails; review metrics against the funnel table; fix the weakest stage; prepare the Product Hunt launch for when 10 customers are paying |

## Pricing experiments to run (one at a time)

1. 14-day Agency trial with card vs. free plan only.
2. Annual prepay discount 2 months vs. 3 months.
3. Usage pricing ($6/site/month, min $30) vs. tiers, for agencies with uneven books.
