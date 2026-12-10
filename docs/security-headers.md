# Browser security headers

## Ownership

| Layer | Role |
|-------|------|
| **CloudFront** `aws_cloudfront_response_headers_policy.site` | **Source of truth** for viewer security headers (CSP, HSTS, Referrer-Policy, X-Frame-Options, X-Content-Type-Options, Permissions-Policy, COOP, CORP). Attached to default + `/api/health` behaviors. Also removes `x-amzn-trace-id` and legacy `x-xss-protection` from responses. |
| **Cloudflare** | App root: DNS. Platform `shared-edge`: cache, rate limit, origin-verify **request** header. Does **not** set CSP / Permissions-Policy for this app — avoid duplicating security headers at the edge (double headers / override fights). |
| **S3 origin** | Do not rely on origin-emitted security headers; CloudFront policy uses `override = true`. |

Change headers in Terraform (`infra/terraform/aws/modules/site/cloudfront.tf` + `locals.tf`), then `terraform apply` the env roots. Deploy of static files alone does **not** update CSP or header policy.

## Current policy (summary)

Defined in `local.content_security_policy` and the response headers policy:

- **CSP** (same-origin static listing): `default-src`/`script-src`/`style-src`/`img-src`/`font-src`/`connect-src` `'self'`; `object-src 'none'`; `base-uri`/`form-action`/`frame-ancestors` `'self'`; `upgrade-insecure-requests`.
- **Permissions-Policy**: disable powerful features the listing does not use (`camera`, `microphone`, `geolocation`, `payment`, `usb`, sensors, etc.).
- **HSTS**: 1y, `includeSubDomains`, `preload`.
- **COOP / CORP**: `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin` (defence-in-depth; no COEP — this app does not need `crossOriginIsolated`).
- **Others**: `nosniff`, `SAMEORIGIN` framing, `strict-origin-when-cross-origin` referrer.
- **Not set**: legacy `X-XSS-Protection` (omitted from `security_headers_config` and explicitly listed in `remove_headers_config`). After policy changes, bypass CloudFront cache (`?v=…` or invalidation) when verifying HTML — stale POPs can still show the old header set.

## Changing headers / CSP safely

1. Edit `cloudfront.tf` / `locals.tf` → plan/apply **stg** first.
2. Hard-refresh the custom domain; check DevTools → Network → response headers (and console for CSP violations). For health: `curl -sSID - https://www-stg.7oas7er.com/api/health`.
3. Promote / apply **prod** only when stg is clean.
