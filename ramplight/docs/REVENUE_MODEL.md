# Revenue model

All figures are **projections from stated assumptions**, not results. Nothing has been sold yet. The model is simulated month by month (new customers in, 4% monthly churn out), so MRR, customer count and cumulative revenue are consistent with each other.

## Unit economics

| Item | Assumption | Basis |
|---|---|---|
| Plan mix | 50% Freelancer $49, 40% Agency $149, 10% Studio $349 | Guess; small shops dominate the agency market (average 4.4 employees) |
| ARPU | **$119/month** | From the mix |
| Monthly churn | 4% | Typical for SMB SaaS (3–7%); the retainer lock-in argues lower, small-agency fragility argues higher |
| Lifetime | ~25 months → LTV ≈ $2,975 | 1 / churn × ARPU |
| Gross margin | ~90% | Infra measured at <$10/month per Agency customer worst case (DEPLOYMENT.md), plus Stripe 2.9% + $0.30 |
| Target CAC | ≤ $600 (LTV/CAC ≥ 5) | Founder-led outbound costs time, not money, in year 1 |

**The value equation for the buyer:** one client on a $150/month monitoring retainer pays for the Agency plan. Published agency plans run $89–$725/month per client (RESEARCH.md), so a 25-site agency that converts 5 clients to retainers grosses $750–$3,600/month on a $149 tool.

## New paying customers per month (base case)

| Months | New/month | Where they come from |
|---|---|---|
| 1–2 | 4 | Founder outbound: ~300 personalised emails/month to agencies, each with a free scan of one of *their own clients'* sites |
| 3–6 | 10 | Outbound + free public scanner (SEO, shares) + agency communities |
| 7–12 | 22 | + Affiliate program (20% recurring), WordPress/Webflow partner listings, content |
| 13–24 | 40 | + EU push (EAA), first part-time salesperson or partner reseller deals |
| 25+ | 60 | Compounding channels; possible direct-to-merchant plugin line |

## Paths to the milestones

| Milestone (cumulative revenue) | Slow (×0.5) | **Base** | Fast (×1.6) | What has to be true |
|---|---|---|---|---|
| **$1,000** | month 3 | **month 2** (8 customers) | month 2 | 8 agencies pay. Needs ~300 emails and ~25 calls. |
| **$10,000** | month 7 | **month 5** (36 customers, $4.3k MRR) | month 4 | Outbound repeatable; first referrals |
| **$100,000** | month 16 | **month 13** (188 customers, $22k MRR) | month 11 | A second channel works (SEO or affiliates) |
| **$1,000,000** | month 40 | **month 30** (~700 customers, $84k MRR) | month 25 | 0.35% of US web-design businesses, plus EU; churn held ≤4% |

Base case snapshots: month 6 → 44 customers, $5.3k MRR; month 12 → 154 customers, $18.3k MRR; month 24 → 482 customers, $57k MRR; month 36 → 876 customers, $104k MRR (≈ $1.25M ARR).

## Sensitivities that matter most

1. **Churn.** At 7% monthly instead of 4%, base-case month-36 MRR drops by roughly 40%. The evidence log, regression alerts and client-facing reports exist to fight this.
2. **Plan mix.** If everyone buys Freelancer ($49), ARPU falls to $49 and the $1M milestone moves out by ~2 years. Per-site limits are set so a real agency outgrows Freelancer quickly.
3. **Outbound reply rate.** The month-1 to month-6 numbers assume 6–8% positive replies on personalised emails with a real scan attached. If replies are under 3% after 300 sends, change the offer before adding volume (see GO_TO_MARKET.md kill criteria).

## Expansion revenue not in the model

- Paid manual audits through partner auditors (referral margin 15–25%).
- VPAT/ACR generator module for agencies with SaaS clients selling to US public bodies.
- Direct-to-merchant Shopify/WordPress plugin as a second, self-serve funnel.
- Extra-site packs above plan limits ($5/site/month).
