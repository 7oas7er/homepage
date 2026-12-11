# Grafana dashboard template (solo+AI apps)

Canonical **structure, content, and formatting** for public web apps cloned from Homepage
(also proven on Netrunner). Product-specific hosts, probe job names, CloudFront `Name`
tags, and GitHub workflow file names are parameters — do not invent a different layout
per app.

Reference implementation:

- Generator: `infra/terraform/grafana/scripts/generate-env-dashboards.py`
- Published JSON: `infra/terraform/grafana/dashboards/<slug>-prod.json` and `<slug>-stg.json`
- Terraform: `grafana_folder` + `grafana_dashboard` `for_each` over those files (inject
  `cf_zone` / `gh_owner` / `gh_repo` textbox defaults from tfvars)

Platform wiring (Infinity + GitHub **plugin** + shared CloudWatch DS `cloudwatch-platform`): [`7oas7er/platform`](https://github.com/7oas7er/platform) `shared-obs` ([platform ADR 0004](https://github.com/7oas7er/platform/blob/staging/docs/adr/0004-shared-cloudwatch-datasource.md)). App root owns folder, dashboards, synthetics, optional CloudWatch scrape (pause after panel migration), per-app GitHub DS only — see [ADR 0004](adr/0004-grafana-first-observability.md) and [ADR 0007](adr/0007-shared-edge-and-obs-platform.md).

## Shape

| Item | Rule |
|------|------|
| Count | **Two** dashboards per app — Production and Staging — not one combined overview |
| Titles | `<Product> — Production` / `<Product> — Staging` |
| UIDs | `<slug>-prod` / `<slug>-stg` |
| Folder | One Grafana folder titled with the product name |
| Refresh | `1m` |
| Default time | `now-6h` → `now` (browser timezone) |
| Tags | `<slug>`, `prod`\|`stg`, `synthetics`, `observability`, `cloudflare`, `github` |
| Schema | Grafana schemaVersion **39** (match generator) |

Each dashboard is **environment-scoped**: panels filter to that env’s hostname, CloudFront
distribution `Name` tag, and synthetic probe jobs. Do not mix prod and stg series on one board.

## Variables (templating)

| Name | Type | Notes |
|------|------|--------|
| `datasource` | Prometheus | Grafana Cloud synthetics (and scrape leftovers while enabled) |
| `loki` | Loki | Synthetic check logs |
| `infinity` | Infinity | Default uid `infinity-cloudflare` (platform) |
| `github` | GitHub | Default uid `github-<slug>` (app DS) |
| *(hardcoded)* | CloudWatch | uid `cloudwatch-platform` (platform shared-obs) for AWS metric panels |
| `cf_zone` | textbox | Zone tag; Terraform injects from `cloudflare_zone_tag` |
| `gh_owner` / `gh_repo` | textbox (often hidden) | Terraform injects; used by CI panels + commit annotations |

## Section order (top → bottom)

Keep this order and these row titles (env-specific hostnames/jobs inside panels):

1. **Traffic — request rate (req/s)** — five fixed windows (see below). CF Adaptive: `count / bucket_seconds` (`datetimeMinute` → `/60`, `datetimeHour` → `/3600`); year CloudWatch: `Requests` Sum → `m1/PERIOD(m1)` via uid `cloudwatch-platform`. Use rate, not absolute bucket counts, so hour/day/month y-scales are comparable.
2. **Errors — 4xx / 5xx (% of requests; CF Adaptive ≤30d; year = CloudWatch)** — y-axis 0–100%. CF Adaptive: one query per panel selecting `ratio { status4xx status5xx }` (Cloudflare's `count(4xx|5xx) / count` per time bucket, 0–1) plotted with unit `percentunit`, no panel transforms. Do **not** split total/4xx/5xx into separate queries + `joinByField` + `calculateField`: the join suffixes field display names with the refId (`total A`, `4xx B`), the by-name lookup misses, and `parseFloat("4xx…")` = 4 yields a flat 400% (pinned at 100%). Year: CloudWatch `4xxErrorRate` / `5xxErrorRate` Average via `cloudwatch-platform` (already %).
3. **Latency — CF edge TTFB + origin duration (Adaptive ≤30d)** — Infinity-only: `avg` + P50/P95 for `edgeTimeToFirstByteMs` and `originResponseDurationMs`. No year panel (Adaptive capped ~30d; CloudFront `OriginLatency` empty without additional metrics).
4. **Synthetics — availability** — site + critical API uptime stats, success/latency charts, check logs
5. **Cloudflare — volume** — bandwidth, visits, status mix
6. **Cloudflare — cache & bots** — cache status, verified bots, countries
7. **Cloudflare — paths & firewall** — top paths; firewall **events table** (not aggregated groups)
8. **GitHub Actions CI** — deploy + terraform-plan workflow runs/usage

Annotation: **GitHub commits** on the GitHub DS (`owner`/`repository` from variables).

## Fixed time windows (traffic / errors / latency)

Metric tiles use **panel `timeFrom`**, not the dashboard picker alone — so hour/day/week/month/(year) stay comparable.

| Window label | `timeFrom` | Source | Used by |
|--------------|------------|--------|---------|
| Last hour | `now-1h` | Cloudflare Adaptive (`datetimeMinute`) | traffic, errors, latency |
| Last day | `now-1d` | Cloudflare Adaptive (`datetimeHour`) | traffic, errors, latency |
| Last week | `now-7d` | Cloudflare Adaptive (`datetimeHour`) | traffic, errors, latency |
| Last month | `now-29d` | Cloudflare Adaptive (`datetimeHour`) — Adaptive max span ≈ 30d; use **29d** so inclusive bounds stay under `maxDuration`; **no** `datetimeDay_ASC` | traffic, errors, latency |
| Last year | `now-365d` | Shared CloudWatch DS `cloudwatch-platform` (AWS ~15 months; CloudFront `us-east-1`, `DistributionId` + `Region=Global`) | traffic, errors **only** (no latency year) |

## Formatting / layout

- Grid width **24**. Traffic/errors/latency tiles: **h=4, w=8**, **3 per row** (traffic/errors five windows → two rows: 3+2; latency four windows → 3+1).
- Timeseries: line width 2, light fill; request/error volume may use bars where the generator does.
- Legend list at bottom; multi tooltip.
- Synthetics uptime as **stat** panels; same tile size as metric windows where practical.
- Prefer env-scoped titles in synthetics (`prod site`, `stg /api/…`).

## Cloudflare Adaptive / GraphQL constraints (do not “fix” by expanding queries)

- Query **`httpRequestsAdaptiveGroups`** for traffic/latency; **`firewallEventsAdaptive`** (table rows) for firewall — **never** `firewallEventsAdaptiveGroups` on Free (still blocked even when the zone is Pro).
- Infinity GraphQL query must live in `url_options.body_graphql_query` (and/or `url_options.data`). A top-level `data` field is ignored → empty query → misleading JSONata errors.
- Fixed-window Infinity panels must use **`${__timeFrom:date:iso}` / `${__timeTo:date:iso}`** (Infinity backend macros). Do **not** use Grafana `${__from}` / `${__to}` — those follow the dashboard picker only, so panel `timeFrom` (hour/day/week/month) is ignored and longer tiles look empty.
- Filter by `clientRequestHTTPHost` for the env host; zone via `${cf_zone}`.
- Latency (Pro timing insights): Infinity-only `avg` + P50/P95 for `edgeTimeToFirstByteMs` and `originResponseDurationMs`. Adaptive span ≤ ~30d — **no** latency year panel. Do **not** mix empty CloudWatch `OriginLatency` (needs CloudFront additional metrics).
- Year-window traffic/errors: query shared CloudWatch DS uid **`cloudwatch-platform`** (do not recreate in the app). CloudFront: region `us-east-1`, dimensions `DistributionId` + `Region=Global`, account `877710816497`. Prefer the env’s Terraform `distribution_id` (GitHub `AWS_DISTRIBUTION_ID`) over scrape `Name` tags.
- Do **not** point AWS metric panels at Prometheus `aws_*` scrape series once the live DS is wired.

## CloudWatch scrape expectations

- Optional while dashboards still need it; after panels use `cloudwatch-platform`, set `enable_cloudwatch_scrape = false` in gitignored grafana tfvars and apply to stop idle GetMetricData.
- If scrape remains: `AWS/CloudFront` (include **`OriginLatency` Average**) and app compute when present (e.g. `AWS/Lambda`). Prefer **900s** interval; CloudFront → `us-east-1`.
- Keep-list floor (scrape): CF Requests/5xxErrorRate/OriginLatency (avoid BytesDownloaded / TotalErrorRate / Duration Maximum unless a panel needs them). Label `project=<slug>`. No dedicated “CloudWatch section” on the dashboard.

## GitHub CI panels

- Targets put the workflow **file name** in `options.workflow` (not a top-level `workflow` field), or the plugin returns `workflow not found`.
- Cover at least the app’s **deploy** and **terraform-plan** workflows.

## New app checklist

1. Copy/adapt `generate-env-dashboards.py` — replace product title, slug, hosts, probe job names, CloudFront `Name` tags, GitHub DS uid, workflow file names, `project=` label in PromQL.
2. Emit `<slug>-prod.json` / `<slug>-stg.json`; wire `for_each` in `dashboard.tf` like Homepage.
3. Update product overlay rule (`*-observability.mdc`) with paths and synthetic API path.
4. Apply app `infra/terraform/grafana/` after synthetics URLs exist; CloudWatch panels need platform `cloudwatch-platform` already applied. Pause per-app scrape in tfvars when ready.
5. Do **not** recreate Infinity, the GitHub catalog plugin, or the shared CloudWatch DS in the app.

Anti-pattern: a single “overview” dashboard that mixes prod+stg or relies on the global time picker instead of fixed windows for the top metric rows.
