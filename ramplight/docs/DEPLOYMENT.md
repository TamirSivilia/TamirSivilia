# Deployment

**Status (2026-12-19):** the Docker image was built and run in this session. It refuses to start in production without an https `BASE_URL` and a strong `APP_SECRET`, runs as the unprivileged `pwuser`, answers `/healthz`, and completed a real scan inside the container. It has **not** been deployed to a public host yet: that needs an account, a domain and payment details, which only the owner can provide.

## What runs

One Node process (Node ≥ 22.18; the image ships Node 24) serves HTTP and, by default, also runs the scan worker. Data lives in one SQLite file (WAL mode). Chromium comes from the Playwright base image, version-matched to `playwright-core` 1.63.0.

```
web + worker (1 process) ──► SQLite on a volume (/data)
        │
        └── headless Chromium (one page at a time per worker)
```

## Option A: Fly.io (recommended to start, ~$10–30/month)

```bash
fly launch --no-deploy --name ramplight-app      # creates fly.toml; choose a region near your customers
fly volumes create data --size 3                  # SQLite lives here
# in fly.toml: [mounts] source="data" destination="/data"; internal_port = 3000; VM: 2 GB RAM, shared-cpu-2x
fly secrets set NODE_ENV=production BASE_URL=https://app.yourdomain.com TRUST_PROXY=1 \
  APP_SECRET=$(openssl rand -hex 32) SUPPORT_EMAIL=... MAIL_FROM=... RESEND_API_KEY=... \
  STRIPE_SECRET_KEY=... STRIPE_WEBHOOK_SECRET=... STRIPE_PRICE_FREELANCER=... STRIPE_PRICE_AGENCY=... STRIPE_PRICE_STUDIO=...
fly deploy
fly certs add app.yourdomain.com
```

SQLite means **one machine** for the web process. Scale scanning by adding worker machines only after moving to Postgres (below).

## Option B: any VPS with Docker (Hetzner, DigitalOcean)

```bash
docker build -t ramplight .
docker run -d --name ramplight --restart unless-stopped -p 127.0.0.1:3000:3000 \
  -v ramplight-data:/data --env-file .env --shm-size=1g ramplight
```
Put Caddy or nginx in front for TLS (`reverse_proxy 127.0.0.1:3000`) and set `TRUST_PROXY=1`.

Building behind a TLS-intercepting proxy (as in the build sandbox) needs the proxy's CA as a build secret:
`docker build --secret id=ca,src=/path/to/ca.crt -t ramplight .` Normal builds don't need it.

## Required before taking money

1. **Stripe** (test mode first): create the product with three monthly recurring prices (and optional yearly ones), copy the price IDs into the env vars. Add a webhook endpoint `https://app.yourdomain.com/webhooks/stripe` for `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`; copy its signing secret to `STRIPE_WEBHOOK_SECRET`. Enable the Customer Portal (cancel, update card, invoices). Turn on Stripe Tax if you sell to EU businesses.
2. **Email:** a Resend (or similar) account with the sending domain verified (SPF, DKIM, DMARC). Without `RESEND_API_KEY` emails are only logged.
3. **Egress firewall** for the scanner (see SECURITY.md). On Fly, machines can reach the private 6PN network: block `fdaa::/16` egress or run scanners in a separate app/org.
4. **Backups:** `sqlite3 /data/ramplight.db ".backup /data/backup-$(date +%F).db"` daily, copied off-host (Litestream to S3/R2 is the simple continuous option).
5. **Legal:** fill the bracketed company details in the footer and `/legal/*`, and have privacy and terms reviewed.

## Verify after deploy

```bash
curl -fsS https://app.yourdomain.com/healthz
# Sign up, add your own site, wait for the scan, open the share link in a private window.
# Stripe test card 4242 4242 4242 4242 → plan shows "Agency" within seconds (webhook working).
stripe trigger customer.subscription.deleted   # plan falls back to Free
```

## Capacity and cost

Measured in this session: ~0.75 s per page on small fixture pages (including a 200 ms politeness delay). Real marketing sites are heavier; plan on **3–6 s per page**. One 2 vCPU / 2 GB machine running one worker therefore handles roughly 15,000–28,000 pages a day.

| Customer | Worst-case pages/day | Share of one $25/mo machine |
|---|---|---|
| Freelancer, 5 sites × 50 pages weekly | ~36 | <1% |
| Agency, 25 sites × 200 pages daily | 5,000 | 20–33% (~$5–8/mo) |
| Studio, 75 sites × 500 pages daily | 37,500 | 1.5–2.5 machines (~$40–60/mo) |

Daily full-site monitoring is the expensive feature. Before Studio customers arrive, change daily monitoring to "changed pages daily, full site weekly" (see EXECUTION_LOG.md, next actions).

## When to leave SQLite

Move to Postgres when you need more than one worker machine or zero-downtime deploys (roughly 150–300 active customers). The data layer is `src/db.ts` plus plain SQL; the queue claim (`UPDATE … RETURNING`) maps to `SELECT … FOR UPDATE SKIP LOCKED`.
