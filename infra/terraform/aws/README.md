# Homepage AWS Terraform

One AWS account, two environments:

| Env | Root | Hostname |
|-----|------|----------|
| Staging | [`envs/stg`](envs/stg) | `www-stg.7oas7er.com` |
| Production | [`envs/prod`](envs/prod) | `www.7oas7er.com` |

Shared module: [`modules/site`](modules/site). The GitHub OIDC provider lives in **stg** only; prod looks it up with a data source.

Bootstrap root: [`bootstrap`](bootstrap) creates the shared S3 state bucket.

## Remote state

State is stored in S3 (not git):

| Root | State key |
|------|-----------|
| `bootstrap` | `bootstrap/terraform.tfstate` |
| `envs/stg` | `envs/stg/terraform.tfstate` |
| `envs/prod` | `envs/prod/terraform.tfstate` |
| `../cloudflare` | `cloudflare/terraform.tfstate` |
| `../grafana` | `grafana/terraform.tfstate` |

- Bucket: `shared-homepage-terraform-state-bucket` (versioned, encrypted, private)
- Locking: S3 native lock files (`use_lockfile = true`); requires Terraform **>= 1.10**
- After changing backend lock settings, run `terraform init -reconfigure` in that root

After cloning the repo on a new machine, run `terraform init` in each root (with AWS profile `7oas7er-terraform`). No local state copy is required.

Local `*.tfstate` / `*.tfstate.*` files remain gitignored. Old local backups under each env can be deleted once you are satisfied the remote state is correct.

## Resource naming

AWS resource names follow:

`[environment]-homepage-[purpose]-[resource-type]`

Examples for `stg`:

- `stg-homepage-site-bucket`
- `stg-homepage-access-logs-bucket`
- `stg-homepage-github-deploy-role`
- `stg-homepage-site-oac`
- `stg-homepage-site-distribution` (CloudFront comment / `Name` tag)

Shared bootstrap resources use `shared` as the environment segment.

Renaming named resources (buckets, roles, OACs) forces Terraform to replace them. Update GitHub Actions `AWS_*` variables after the prod deploy role / bucket names change. The site bucket is not versioned — `homepage/` in git is the source of truth.

## Apply order

1. Apply **bootstrap** once (already done if the state bucket exists).
2. Create/validate an ACM certificate in `us-east-1` for `www-stg.7oas7er.com` and set `site_certificate_arn` in `envs/stg/terraform.tfvars`.
3. Apply **stg**.
4. Apply Cloudflare with `stg_cloudfront_domain_name` set to the stg `distribution_domain_name` output.
5. Apply **prod**.
6. Point Cloudflare `prod_cloudfront_domain_name` at the prod distribution.
7. Put Terraform deploy outputs into GitHub Environments: `staging` ← stg outputs, `production` ← prod outputs (`AWS_DEPLOY_ROLE_ARN`, `AWS_REGION`, `AWS_SITE_BUCKET`, `AWS_DISTRIBUTION_ID`). Also set `SITE_HOST` (`www-stg.7oas7er.com` / `www.7oas7er.com`), `CLOUDFLARE_ZONE_ID` (Cloudflare `zone_id` output), and secret `CLOUDFLARE_API_TOKEN` (Zone Cache Purge) so deploy can purge the Cloudflare edge.
8. Deploy path: merge to `staging` for stg; merge `staging` → `main` for prod. OIDC subjects match the GitHub Environments (`…:environment:staging` / `…:environment:production`); lock Environments to those branches in GitHub deployment rules.

## Access logging

Each env module creates a private `{env}-homepage-access-logs-bucket` (SSE-S3, Block Public Access, 90-day lifecycle):

- **CloudFront** standard logging **v2** (CloudWatch Logs delivery → S3 prefix `cloudfront/`; delivery APIs in `us-east-1`, bucket in `eu-north-1`). Uses JSON output (not Parquet) to avoid conversion charges.
- **S3 site bucket** server access logs → prefix `s3-site/`.

## Static `/api/health` and CloudWatch alarms

- `/api/health` is a static JSON object at `homepage/api/health` (deployed to the site bucket; ADR 0009). Grafana synthetics keep probing that URL.
- Metric alarm (module `enable_cloudwatch_alarms`, default `true`; **prod only** — stg sets `false`):
  - CloudFront **5xxErrorRate** > 5% (us-east-1, Global dimension): `prod-homepage-site-5xx-alarm`

## Cloudflare origin verify

CloudFront rejects requests that lack a matching `X-Origin-Verify` header. Transform Rules in [`7oas7er/platform`](https://github.com/7oas7er/platform) `shared-edge` inject that header for Homepage (and sibling) hostnames. Direct `*.cloudfront.net` URLs return 403.

- Set the same value in `envs/stg` / `envs/prod` `origin_verify_secret` and platform `shared-edge` `homepage_stg_origin_verify_secret` / `homepage_prod_origin_verify_secret`.
- Prefer distinct secrets per environment. Store them only in local `terraform.tfvars` (gitignored).
- Apply **shared-edge** before enabling/updating the CloudFront Function gate so legitimate traffic is never locked out.
- **Rotation**: follow [origin-verify secret rotation](../docs/origin-verify-secret-rotation.md).
- This repo’s Cloudflare root is **DNS only** (`infra/terraform/cloudflare`). Cache, rate-limit, and www/apex redirects live in platform `shared-edge`.

## CI plan

GitHub Actions runs `terraform fmt` / `validate` / `plan` on infra changes (see [terraform-plan-ci.md](../docs/terraform-plan-ci.md)). Apply remains local. After creating the plan role, store `github_terraform_plan_role_arn` and related secrets on GitHub Environment **terraform**.

## Local commands

```bash
export AWS_PROFILE=7oas7er-terraform
cd bootstrap   # first time / changes to state backend resources
# or: cd envs/stg   # or envs/prod
cp terraform.tfvars.example terraform.tfvars   # first time, if needed
terraform init -reconfigure   # if you previously had profile= in the backend
terraform plan
terraform apply
```
