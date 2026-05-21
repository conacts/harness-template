# Observability

We use Vercel Observability.

Vercel is the default source of truth for platform observability in deployed
environments. It automatically captures the platform-level signals we need to
understand runtime behavior, including deployment logs, function logs,
performance data, traffic patterns, and the operational views exposed through
the Vercel dashboard.

Telemetry is the raw signal an application emits: logs, metrics, traces,
events, and measurements. Observability is the practice and tooling that turns
those signals into answers about how the system behaves in production.

Add application code here only when the platform defaults are not enough. Good
reasons include domain-specific structured logs, custom events, OpenTelemetry
spans, or provider-specific wiring that should be shared by multiple apps.

Use `packages/logger` for repo-owned application logging helpers. This package
remains the statement of platform observability ownership; logger owns the
application event shape and local drains.

Reference: https://vercel.com/docs/observability
