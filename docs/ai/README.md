# AI System Notes

This directory captures the durable design direction for AI-native primitives in
the template. These docs are planning contracts, not proof that every package
already exists.

The current mental model is:

```text
packages/ai
  -> model/provider execution primitive

packages/chat
  -> durable AI conversation primitive

packages/agents
  -> durable delegated work primitive

packages/tools
  -> AI SDK-aligned product tool contract primitive
```

`packages/ai` should stay low-level and broadly reusable. Product packages
should be free to call AI operations for their own prompts, schemas, and output
meaning without being forced through a chat or agent abstraction.

`packages/chat` should own durable AI-facing conversations: immutable completed
messages, streaming state, attachments, citations, transcript reconstruction,
and links to AI generations or agent runs.

`packages/agents` should own durable execution identity: reusable profiles,
agent runs, permission snapshots, steps, tool invocations, approvals,
and artifacts.

`packages/tools` should own the reusable AI SDK-aligned tool contract: durable
ids, AI SDK tool names, schemas, permission metadata, `needsApproval`, `strict`,
validation, and registry primitives. Concrete product tools stay co-located with
the package that owns the product behavior.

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

## Reading Order

1. `package-boundaries.md` for the package ownership model.
2. `streaming-and-rendering.md` for AI SDK UI message, streaming, and renderer
   rules.
3. `chat.md` for the conversation package shape.
4. `agents.md` for the agent package shape.
5. `roadmap.md` for the proposed implementation order.

## Source References

- Vercel AI SDK v6 should be treated as the chat and agent protocol reference.
- AI SDK `UIMessage.parts` should be treated as the durable message payload
  protocol.
- AI Elements should be the first-choice renderer for browser UI.
- Vercel's chatbot repository is a useful reference, but not the template
  contract. Borrow the concepts, not the app-specific implementation.

Useful public references:

- [AI SDK UI message streams](https://ai-sdk.dev/docs/reference/ai-sdk-ui/create-ui-message-stream)
- [AI SDK validateUIMessages](https://ai-sdk.dev/docs/reference/ai-sdk-core/validate-ui-messages)
- [AI SDK ToolLoopAgent](https://ai-sdk.dev/docs/reference/ai-sdk-core/tool-loop-agent)
- [AI SDK agent UI stream response](https://ai-sdk.dev/docs/reference/ai-sdk-core/create-agent-ui-stream-response)
- [AI Elements](https://elements.ai-sdk.dev/)
- [AI Elements Conversation](https://elements.ai-sdk.dev/components/conversation)
