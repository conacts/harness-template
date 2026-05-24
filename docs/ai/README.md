# AI System Notes

This directory captures the durable design direction for AI-native primitives in
the template. These docs are planning contracts, not proof that every package
already exists.

The current mental model is:

```text
packages/ai
  -> model/provider execution primitive

packages/chat
  -> durable AI chat primitive

packages/agents
  -> durable delegated work primitive

packages/tools
  -> AI SDK-aligned product tool contract primitive

packages/agent-runtime-tools
  -> shared runtime registry composition for product-owned tools
```

`packages/ai` should stay low-level and broadly reusable. Product packages
should be free to call AI operations for their own prompts, schemas, and output
meaning without being forced through a chat or agent abstraction.

`packages/chat` should own durable AI-facing chats: immutable completed
messages, streaming state, attachments, citations, transcript reconstruction,
and links to AI generations or agent runs.

`packages/agents` should own durable execution identity: reusable profiles,
agent runs, permission snapshots, steps, tool invocations, approvals,
and artifacts.

`packages/tools` should own the reusable AI SDK-aligned tool contract: durable
ids, AI SDK tool names, schemas, permission metadata, `needsApproval`, `strict`,
validation, and registry primitives. Concrete product tools stay co-located with
the package that owns the product behavior.

`packages/agent-runtime-tools` composes concrete product tools into the registry
used by runtime hosts. `apps/api` and `apps/ai` consume it so durable run
creation and long-running execution see the same allowlisted tool descriptors.

## Runtime Boundary Contract

The durable system boundary is not the same thing as the runtime engine:

- `packages/agents` owns durable delegated work: profiles, runs, permission
  snapshots, steps, tool invocations, approvals, artifacts, and run status.
- `apps/ai` is a process host. It executes existing durable runs and may expose
  internal runtime endpoints, but it must not become the source of truth for
  runs, permissions, tools, model calls, or product state.
- `packages/tools` owns the reusable tool descriptor contract. Product packages
  own concrete tool behavior, but every agent-visible capability must pass
  through a registered descriptor.
- `packages/agent-runtime-tools` owns shared tool-set composition for runtime
  hosts. It does not own product tool behavior.
- `packages/ai` owns model/provider execution policy and AI generation records.
  The integrated `apps/ai` executor uses the package model policy for
  WorkflowAgent model selection, opens a pending `ai_generations` row before
  each model step, links the generation id onto agent steps and tool
  invocations, then completes or fails that generation through `packages/ai`.
  No meaningful model call should happen without a durable AI generation record.
- The canonical agent loop is the AI SDK adapter under
  `packages/agents/src/sdk/`. Flue is optional runtime infrastructure for
  process hosting, sandboxing, or session ergonomics; Flue routes should stay
  behind explicit facades, and Flue run ids are runtime metadata, not durable
  product ids.
- The current `apps/ai` internal executor is the AI SDK runtime path. It loads
  an existing `agentRunId`, builds runtime and tool context, runs the shared
  WorkflowAgent adapter, records model/tool progress through `packages/agents`,
  pauses on durable approval requests, resumes approved or denied tool calls,
  honors durable cancellation, and completes or fails the durable run.
- Product agent flows are named profile/run presets in
  `packages/agent-runtime-tools`, not new route families. A flow defines the
  profile payload, allowed tool ids, permission snapshot defaults, and policy
  metadata used by the existing profile and run APIs.

## Non-Negotiable Defaults

- Keep every durable AI, chat, and agent record scoped to an organization.
  Workspace scope is optional, but it must never cross organizations.
- Store operational metadata in `ai_generations`; do not store raw prompts, raw
  documents, raw provider payloads, secrets, cookies, hidden chain-of-thought,
  or unredacted customer content by default.
- Persist only committed chat messages. Streaming state is mutable until a final
  message is validated and committed.
- Persist only visible/safe reasoning summaries or model-exposed reasoning
  parts. Never persist hidden chain-of-thought or raw provider internals.
- Agents must invoke registered tools through `packages/tools`. Do not let
  agent runs grow around arbitrary service calls.

## SDK Version Boundaries

The repository intentionally uses dependency islands while Vercel Chat SDK and
AI SDK agents are on different major tracks:

- `packages/chat` uses `chat@4.29` with `ai@6.0.190` because the published Chat
  SDK peer dependency still targets AI SDK v6.
- `packages/ai`, `packages/tools`, and `packages/agents` use AI SDK v7 canary
  for model execution, tool descriptors, and `WorkflowAgent`.

Do not export raw AI SDK v6 types from the chat ledger. Chat should persist
repo-owned message part JSON and expose Chat SDK helpers only from
`@repo/chat/sdk`. Agent runtime adapters should translate durable chat
transcripts into AI SDK v7 model messages at the boundary.

## Reading Order

1. `package-boundaries.md` for the package ownership model.
2. `streaming-and-rendering.md` for AI SDK UI message, streaming, and renderer
   rules.
3. `chat.md` for the chat package shape.
4. `agents.md` for the agent package shape.
5. `roadmap.md` for the proposed implementation order.

## Source References

- Vercel AI SDK v7 should be treated as the canonical agent and model execution
  protocol reference. The current agent runtime adapter uses the canary
  `@ai-sdk/workflow` `WorkflowAgent` API behind
  `packages/agents/src/sdk/ai-sdk`.
- Flue is an optional runtime host/sandbox layer. Keep Flue-specific APIs behind
  `apps/ai` or a future runtime adapter, and do not let Flue replace the durable
  `packages/agents` ledger.
- Vercel Chat SDK 4.29 should be treated as a separate v6 peer-dependency
  island until a Chat SDK release targets AI SDK v7.
- AI SDK `UIMessage.parts` should be treated as the durable message payload
  protocol.
- AI Elements should be the first-choice renderer for browser UI.
- Vercel's chatbot repository is a useful reference, but not the template
  contract. Borrow the concepts, not the app-specific implementation.

Useful public references:

- [AI SDK UI message streams](https://ai-sdk.dev/docs/reference/ai-sdk-ui/create-ui-message-stream)
- [AI SDK validateUIMessages](https://ai-sdk.dev/docs/reference/ai-sdk-core/validate-ui-messages)
- [AI SDK v7 WorkflowAgent](https://ai-sdk.dev/v7/docs/agents/workflow-agent)
- [AI SDK runtime and tool context](https://ai-sdk.dev/v7/docs/ai-sdk-core/runtime-and-tool-context)
- [AI SDK agent UI stream response](https://ai-sdk.dev/docs/reference/ai-sdk-core/create-agent-ui-stream-response)
- [AI Elements](https://elements.ai-sdk.dev/)
- [AI Elements Chat](https://elements.ai-sdk.dev/components/chat)
