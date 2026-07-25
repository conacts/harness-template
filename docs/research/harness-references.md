# Harness References

This is a working research index for ideas that may influence the template.
Clone candidates into `.repos/` when local inspection is useful, then promote
only the durable learning into tracked docs or code.

`.repos/` is reserved for external repository checkouts. Put harness-specific
scripts, package API trials, generated reports, and disposable learning
applications under `.experiments/`.

## OpenAI Harness Engineering

Source: https://openai.com/index/harness-engineering/

Useful ideas:

- keep repository knowledge as the system of record
- use a short `AGENTS.md` as a map, not an encyclopedia
- make applications bootable per git worktree
- expose UI, logs, metrics, and traces to agents
- enforce architecture with mechanical checks
- capture repeated cleanup as recurring, targeted maintenance work

## next-forge

Source: https://github.com/vercel/next-forge

Useful ideas:

- production-shaped Turborepo layout
- clear deployable `apps/` and shared `packages/` split
- opinionated defaults for auth, database, email, observability, payments,
  security, and docs
- package boundaries that make app composition predictable

Evaluation notes:

- Good structure reference for a mature TypeScript monorepo.
- The template should borrow the clarity of boundaries, not necessarily the
  exact provider stack.

## Flue

Source: https://github.com/withastro/flue

Useful ideas:

- explicit harness, session, task, sandbox, tool, and skill vocabulary
- runtime-agnostic agent execution model
- lightweight virtual sandboxes for simpler agents
- real sandbox/container option for coding agents
- typed result schemas from agent calls

Evaluation notes:

- Promising conceptual reference for agent harness architecture.
- Experimental status means adoption should wait for a focused spike.
