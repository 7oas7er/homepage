# Homepage — Grafana Cloud observability

Observability for Homepage lives in **Grafana Cloud Free** (synthetics, on-demand CloudWatch panels via platform DS `cloudwatch-platform`, optional CloudWatch scrape, Cloudflare edge analytics via GraphQL, GitHub Actions). Cloudflare stays DNS/edge only — metrics are **pulled into** Grafana; do not add a second monitoring SaaS in Cloudflare.

CloudWatch scrape remains enabled by default in code (`enable_cloudwatch_scrape = true`) so apply stays non-destructive until Frank pauses it. After this root’s dashboards are applied with live CloudWatch panels, set `enable_cloudwatch_scrape = false` in gitignored `terraform.tfvars` and re-apply to drop the Cloud Provider scrape job (IAM role kept). Org RCP must exempt Grafana Labs account `008923505280` from the outside-org `sts:*` deny, or AssumeRole fails with `aws_authentication_error`.

## What this root manages

| Resource | Purpose |
|----------|---------|
| `shared-homepage-grafana-cloudwatch-role` | IAM role Grafana Labs assumes to read CloudWatch |
| `grafana_cloud_provider_aws_account` | Links the AWS account to the Grafana stack |
| `grafana_cloud_provider_aws_cloudwatch_scrape_job` | One job `homepage-cloudwatch`: CloudFront, **900s** |
| Synthetic HTTP checks | Prod/stg site + `/api/health` (prod: ≤2 EU probes @ 15m; stg: 1 probe @ 30m) |
| Infinity data source | Cloudflare GraphQL edge traffic + firewall / rate-limit events (optional until token set) |
| GitHub data source | Actions workflow runs / usage for deploy + terraform-plan (optional until token set) |
| Folder + dashboards `Homepage — Production` / `Homepage — Staging` | Fixed-window traffic/errors/latency + synthetics + Cloudflare edge + GitHub CI |

State key: `grafana/terraform.tfstate` in `shared-homepage-terraform-state-bucket`.

## One-time Grafana setup

1. Create a [Grafana Cloud Free](https://grafana.com/products/cloud/) account and stack.
2. Create a Cloud access policy token with `stacks:read`, `stack-service-accounts:write` (for dashboards), `stack-plugins:read|write|delete` (to install the GitHub plugin), and `integration-management:read|write` for Cloud Provider (or a separate token). Infinity is pre-provisioned on Grafana Cloud — do not try to install it via Terraform (API returns 409).
3. In the stack: **Synthetics → Config** — create an SM access token (`sm_access_token`).
4. Copy `terraform.tfvars.example` → `terraform.tfvars` and fill values (never commit `terraform.tfvars`).
   - IAM trust External ID defaults to the stack `prometheus_user_id`. If account create fails with `aws_authentication_error` and CloudTrail shows no `AssumeRole`, copy the External ID from **Cloud Provider → AWS → Add account** into `grafana_aws_external_id`.
   - Cloud Provider API URL comes from the stack `cloud_provider_url` automatically (do not invent it from `region_slug`; they can differ).
   - Terraform creates a stack service account `homepage-terraform` to publish the Homepage Production and Staging dashboards.

### Cloudflare edge analytics (Free plan)

Infinity DS `infinity-cloudflare` and the analytics token are owned by
[`7oas7er/platform`](https://github.com/7oas7er/platform) `shared-obs`. This root only
sets `cloudflare_zone_tag` so the dashboard zone variable matches `7oas7er.com`.

Probe script (optional) still lives under `scripts/` here, or use platform
`shared-obs/scripts/probe-cloudflare-graphql.sh`.

### GitHub Actions CI

1. Create a fine-grained PAT for repo `7oas7er/homepage` with **Actions: Read**,
   **Metadata: Read**, and **Contents: Read** if the plugin requires it.
2. Set `github_access_token` in `terraform.tfvars` (or export `TF_VAR_github_access_token`).
3. For CI Plan Grafana, also set Environment **`terraform`** secret `GRAFANA_GITHUB_TOKEN`
   to the same PAT (see [`../docs/terraform-plan-ci.md`](../docs/terraform-plan-ci.md)).
   Without it, every CI plan proposes destroying DS `github-homepage` once the DS exists
   in state (or never creates it). Actions forbids secret names starting with `GITHUB_`.
4. The `grafana-github-datasource` **plugin** is installed by platform `shared-obs`.
   This root only creates DS `github-homepage`.
5. Both env dashboards include GitHub panels for `deploy-homepage.yml` and `terraform-plan.yml`.
   Panel targets must put the file name in `options.workflow` (not a top-level `workflow`
   field) — otherwise the plugin queries an empty name and returns `workflow not found`.

Without the GitHub token, synthetics + CloudWatch still apply; the GitHub DS is skipped.
Dashboards still reference `${github}` → `github-homepage`, so the GitHub filter shows
**Datasource not found** until you apply with the token.

## Dashboards

Platform template (structure / windows / Free limits / new-app checklist):
[`docs/grafana-dashboard-template.md`](../../../docs/grafana-dashboard-template.md).

| Dashboard | Host / CloudFront `Name` tag |
|-----------|------------------------------|
| Homepage — Production | `www.7oas7er.com` / `prod-homepage-site-distribution` |
| Homepage — Staging | `www-stg.7oas7er.com` / `stg-homepage-site-distribution` |

Top rows use **fixed relative ranges** (hour / day / week / month / year for traffic & errors):

- **Requests / 4xx+5xx** — Cloudflare GraphQL Adaptive for ≤29d windows (`${__timeFrom}`/`${__timeTo}` so panel `timeFrom` is honored); **year panels query shared CloudWatch DS** uid `cloudwatch-platform` (`AWS/CloudFront` in `us-east-1`, `DistributionId` + `Region=Global`)
- **Latency** — Infinity-only Cloudflare Adaptive edge TTFB + origin duration (`avg` + P50/P95); hour/day/week/month only (Adaptive ≤~30d; no year panel; no CloudWatch `OriginLatency`)
- Month window is `now-29d` with hourly buckets (`datetimeDay_ASC` is not a valid Adaptive orderBy; `now-30d` can exceed Adaptive `maxDuration`)

Below that: synthetics (env-scoped site + `/api/health`); Cloudflare volume / cache & bots / paths & firewall; GitHub CI. No dedicated CloudWatch dashboard section — AWS series are embedded in traffic / errors year panels only. Do **not** recreate `cloudwatch-platform` here (platform `shared-obs`).

Infinity GraphQL panels must put the query in `url_options.body_graphql_query` (or `url_options.data`). A top-level `data` field is ignored by the backend parser, so Cloudflare gets an empty query, returns `null`, and Infinity surfaces a misleading “JSONata / paths” frame error.

Regenerate JSON after layout edits:

```bash
python3 infra/terraform/grafana/scripts/generate-env-dashboards.py
```

CloudWatch scrape (**900s**, optional): CloudFront Requests/5xxErrorRate/OriginLatency (no Lambda — static site; ADR 0009). Dashboards no longer depend on scrape series; pause with `enable_cloudwatch_scrape = false` after apply.

## Apply

```bash
cd infra/terraform/grafana
cp terraform.tfvars.example terraform.tfvars   # first time
terraform init
terraform plan
terraform apply
```

AWS profile: `7oas7er`. Tokens may also be supplied via `GRAFANA_*` env vars where the provider supports them.

## Notes

- Set `enable_cloudwatch_scrape = false` in `terraform.tfvars` to remove the Cloud Provider AWS account + scrape job without deleting the IAM role (recommended once live `cloudwatch-platform` panels are applied).
- Set `enable_cloudflare_edge = false` to skip Cloudflare zoneTag dashboard wiring; `enable_github_ci = false` skips DS `github-homepage`.
- CloudWatch scrape covers `eu-north-1` and `us-east-1` on one job (CloudFront metrics live in `us-east-1`). Interval **900s**.
- Tagged AWS resources (`Name` tags on Homepage) improve metric discovery.
- Metrics-only for now — no CloudWatch Logs shipping into Grafana.
