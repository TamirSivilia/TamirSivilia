# Security model

## Threats and controls

| Threat | Control | Tested |
|---|---|---|
| **SSRF**: a user asks us to scan `http://169.254.169.254/` or an internal host | URL shape check (http/https, ports 80/443, no credentials, no internal TLDs, no private IP literals); **every** browser request is intercepted and fetched by `guardedFetch`, whose DNS lookup rejects private, loopback, link-local, CGNAT, multicast, reserved, IPv4-mapped/NAT64/6to4-embedded private addresses **at connect time** (no DNS-rebinding window); WebSockets closed, service workers blocked, redirects re-validated hop by hop | `test/unit.test.ts`, `test/scanner.test.ts` |
| Resource abuse via scans | Per-resource 8 MB cap after decompression, 40 MB per page, 25 s navigation timeout, 45 s axe timeout, page caps per plan, free scans rate-limited per IP | partially (limits) |
| Stored XSS from scanned HTML snippets or user input | All output through an auto-escaping template tag; URLs in attributes filtered to http(s); colours to `#hex`; strict CSP (`script-src 'self'`, `style-src 'self'`, no inline) | `test/unit.test.ts`, CSP verified in a real browser |
| CSRF | Per-browser random token cookie (HttpOnly, SameSite=Lax) that every POST must echo; foreign `Origin` rejected | `test/http.test.ts` |
| Alerts to a mistyped address | Email confirmation (3-day single-use link); regression and "report opened" alerts only go to confirmed addresses | `test/http.test.ts` |
| Account takeover | scrypt (N=32768) password hashes; 256-bit session tokens stored only as SHA-256; sessions revoked on password reset; single-use 1-hour reset tokens; constant-time comparisons; dummy hash on unknown emails to avoid timing leaks; login/signup/reset rate limits | `test/http.test.ts` |
| Tenant isolation | Every app query is scoped by `user_id`; share pages use unguessable 144-bit tokens | `test/http.test.ts` (intruder test) |
| Payment tampering | Plans change only from Stripe webhooks with verified signatures (5-minute tolerance) and idempotent event IDs; hosted Checkout, no card data here | `test/http.test.ts`, `test/unit.test.ts` |
| CSV formula injection in evidence export | Cells starting with `= + - @` are prefixed | code |
| Clickjacking / sniffing | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, HSTS in production | `test/http.test.ts` |

## Production requirements (not enforceable in code)

1. **Egress firewall on scanner hosts.** Defence in depth for anything the browser might open outside the request interceptor (e.g. DNS prefetch, preconnect). Block outbound traffic to RFC 1918, 100.64/10, 169.254/16, 127/8, fc00::/7, fe80::/10 and the provider's private network (Fly: `fdaa::/16`).
2. Run Chromium as a non-root user (the image does) and, where the runtime allows it, with its sandbox (`CHROMIUM_SANDBOX=1`, plus Docker's seccomp profile for Chrome).
3. Keep `playwright-core` and the base image on the same version and update monthly (Chromium security fixes).
4. Never set `SCANNER_ALLOW_PRIVATE=1` in production; startup refuses it.

## Known gaps

- No 2FA. Acceptable for v1; add TOTP when agencies ask.
- Rate limits are in-process memory; with several web instances, move them to a shared store.
- The scanner executes the scanned site's JavaScript in Chromium. A Chromium zero-day could escape the renderer; the sandbox, non-root user and egress firewall limit the blast radius.
