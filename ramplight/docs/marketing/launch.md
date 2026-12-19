# Launch copy

## Product Hunt

**Name:** Ramplight
**Tagline (60 chars):** Turn accessibility into billable work for your agency
**Description (260 chars):** Scan any client or prospect site for WCAG 2.2 issues, send a white-label report, give developers copy-paste fixes for WordPress, Shopify and Webflow, and bill monitoring as a retainer. Honest by design: no overlay, no fake "100% compliant" badge.

**First comment (maker):**
I kept seeing the same pattern: small businesses get ADA demand letters or EAA warnings, then call the agency that built their site. Agencies either panic-buy an overlay widget (which the FTC fined the biggest vendor $1M over in 2025) or quote a vague audit.

Ramplight is built for the agency's side of that conversation:
1. Scan a prospect, send them a branded report: an honest reason to start a conversation.
2. Every issue explains who it shuts out and how to fix it, with code and platform notes.
3. Monitoring and an evidence log the agency can bill monthly.

What it does NOT do: certify compliance. Automated checks find a large share of issues, not all, and every report says so. Feedback very welcome, especially from agencies already selling accessibility work.

**Gallery shots to capture:** landing hero; site report with issue cards expanded; white-label share page with an agency logo; statement editor in German; dashboard with 5 client sites.

## Show HN

**Title:** Show HN: Ramplight – accessibility scanning and white-label reports for web agencies

**Text:** Headless Chromium + axe-core scanner with a twist on the usual SSRF problem: the browser never opens connections itself. Every request is intercepted and refetched through a Node client whose DNS lookup rejects private and metadata ranges at connect time, which closes the rebinding gap. The rest is boring on purpose: Fastify, server-rendered HTML with an auto-escaping tag, SQLite queue, strict CSP, and an axe test that runs on its own pages in CI. Happy to talk about scoring, crawling, or why we refuse to print "compliant".

## Landing page A/B ideas (one at a time, 2 weeks each)

1. Headline: "Your clients' sites fail accessibility. That's billable work." vs. "Win clients with an accessibility report they didn't know they needed."
2. Hero CTA: "Scan this page" (free scan) vs. "Scan a client site free" (signup).
3. Price list order: Free first vs. Agency first.
