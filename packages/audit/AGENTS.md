# Audit Package Rules

`packages/audit` owns append-only audit event contracts and persistence.

## Do

- Read `docs/harness/audit.md` before changing audit behavior.
- Keep audit events organization-scoped.
- Treat audit as history, not the current-state source of truth.
- Store only redacted, JSON-compatible metadata.
- Keep package-owned Drizzle queries in this package.
- Use Effect for service behavior and typed failures.
- Keep audit writes fail-loud. Do not silently downgrade audit to best-effort
  unless a repo doc explicitly changes the contract.

## Do Not

- Do not add product-specific SEC-1, GOV-2, or finance action semantics here.
- Do not store raw prompts, raw documents, provider responses, API keys,
  cookies, headers, or other secrets in audit metadata.
- Do not use audit events as a replacement for product tables.
