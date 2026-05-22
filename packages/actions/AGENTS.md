# Actions Package Rules

`packages/actions` owns declarative product capability manifests for
`@repo/actions`.

Package status: `durable-primitive`.

## Do

- Keep actions declarative. An action describes a product capability and its
  expected surfaces; it does not execute the product behavior itself.
- Use Effect-compatible `Schema.TaggedErrorClass` errors for package-owned
  expected failures.
- Keep action ids stable, lowercase, and dotted.
- Keep action vocabulary in `src/vocabulary.ts`; validation and registry
  behavior should build on those exported types instead of creating parallel
  local unions.
- Keep action manifests declarative. Validation belongs in `src/registry.ts`;
  product execution belongs in the owning package, workflow, API adapter, CLI, or
  tool.
- Model API, CLI, SDK, harness, tool, workflow, cron, audit, permission, and
  journey links as metadata until a concrete executor is intentionally added.
- Add checker behavior before adding broad registries.

## Do Not

- Do not make this package a second service layer for product mutations.
- Do not import app runtime, API route modules, CLI command implementations, or
  product repositories into this package.
- Do not record audit events from this package. Product packages own lifecycle
  audit; actions only declare audit expectations.
- Do not add durable storage until source-code manifests prove insufficient.

## Vocabulary

```text
Action = product capability
Tool = AI/agent-callable adapter for a capability
Journey = executable proof that capabilities work together
```

Read `docs/harness/actions.md` before changing action, tool-link, or journey
coverage policy.
