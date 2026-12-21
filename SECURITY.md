# Security Policy

## Supported Versions

Security fixes are maintained on the latest commit of the default branch (`main`).

| Version | Supported |
| --- | --- |
| `main` (latest) | Yes |
| Older snapshots | No |

---

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public GitHub issues or pull requests.

Instead, report suspected issues privately via **GitHub Private Vulnerability Reporting** (`Security` tab → *Report a vulnerability*) or by emailing the repository maintainer directly.

Please include:

1. A clear summary of the vulnerability and potential impact.
2. Steps to reproduce (or a minimal proof of concept).
3. Affected endpoint, file path, or configuration.
4. Any suggested remediation (optional).

You can expect an initial acknowledgment within **72 hours**, followed by status updates as a fix is prepared and verified.

---

## Security Architecture

Vastbound is built as a local-first, single-owner or household self-hosted media archive:

- **No client-side secrets** — Public discovery calls are proxied by the Express backend (`server.ts`). Private credentials or tokens are never embedded in the frontend bundle.
- **Atomic local vault persistence** — Vault writes go to a unique temporary file and are atomically renamed into place inside `VASTBOUND_DATA_DIR` (default `./.vastbound-data`).
- **Vault identifier validation** — Vault IDs are strictly validated against an allowlist regex (`/^[a-z0-9][a-z0-9_-]{0,39}$/`) and resolved path checks prevent directory traversal.
- **Timing-safe webhook verification** — When `JELLYFIN_WEBHOOK_SECRET` is configured, inbound webhook requests are validated using `crypto.timingSafeEqual`.
- **Reserved address checks** — Outbound Jellyfin pull requests enforce `http:`/`https:` schemes and block link-local/unspecified metadata addresses (`169.254.x.x`, `0.0.0.0`, `::`).
- **Safe external links & HTML stripping** — Upstream descriptions are stripped of HTML tags before storage/display, and outbound links are normalized to safe schemes.

---

## Hardening Checklist for Self-Hosting

If you run Vastbound beyond `localhost`:

1. **Keep it behind a reverse proxy with HTTPS** (Caddy, Nginx, Traefik, or Tailscale/WireGuard VPN) rather than exposing port `3000` directly to the public internet.
2. **Add authentication at the proxy layer** — Vastbound intentionally omits built-in user accounts for frictionless LAN/local use. Use proxy Basic Auth, Authelia, Authentik, or Tailscale ACLs for remote access.
3. **Set `JELLYFIN_WEBHOOK_SECRET`** to a strong random value (e.g., `openssl rand -hex 32`) whenever exposing `/api/integrations/jellyfin`.
4. **Never commit your vault data or `.env` files** — Ensure `.vastbound-data/`, `vastbound-data/`, and `.env*` remain in `.gitignore`.
5. **Back up your vault directory regularly** and review configured outbound webhook URLs before saving them.
6. **Keep dependencies updated** with `npm audit` and periodic image rebuilds (`docker compose build --pull`).

---

## Scope Notes

Out-of-scope reports typically include:

- Rate limits, outages, or unexpected metadata changes from third-party keyless public APIs (Apple/iTunes, AniList, TVmaze, Steam, CheapShark, Gutendex, Open Library, Deezer, or HowLongToBeat community proxy).
- Deployments exposing the app publicly without a reverse proxy, TLS, or access control despite the hardening guidance above.
