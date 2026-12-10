# 0009 — Static `/api/health` (no Lambda)

- **Status:** accepted
- **Date:** 2026-12-10

## Context

Homepage inherited a Block Drop–style health Lambda (`/api/health` via Function URL) as a template scaffold for Grafana synthetics. The listing itself is static (ADR 0001). The Lambda returned fixed JSON, still dragged an S3 “health” bucket, IAM role, Function URL origin, strip-AWS-headers CloudFront Function, and Errors/Throttles alarms — burning CloudWatch free-alarm quota without adding product behavior.

## Decision

Serve `/api/health` as a static JSON object under `homepage/api/health` (S3 + CloudFront). Remove the health Lambda, Function URL, Lambda OAC/origin, health bucket, related IAM, and Lambda Errors/Throttles alarms. Keep Grafana synthetic job URLs pointing at `/api/health` (same path and JSON shape). Keep the prod CloudFront 5xx alarm.

## Consequences

- Grafana API probes stay on `/api/health`; site probes already cover HTML.
- Deploy must publish `api/health` with `Content-Type: application/json` before (or with) the Terraform apply that drops the Lambda origin — otherwise probes 404 briefly.
- Agents must not reintroduce a Homepage Lambda “for synthetics”; use static files or point probes at `/`.
