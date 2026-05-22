# Streaming And Rendering

The template should follow the AI SDK message model for browser chat. The
durable payload is a UI message, not a rendered React component.

## UIMessage Parts

When this documentation says to persist `UIMessage.parts`, it means persist the
structured message payload used by the AI SDK:

```ts
{
  id: "message_1",
  role: "assistant",
  parts: [
    { type: "text", text: "Here is the answer." },
    { type: "reasoning", text: "Reasoning text when exposed by the model." },
    {
      type: "tool-search",
      toolCallId: "tool_call_1",
      state: "output-available",
      input: { query: "..." },
      output: { items: [] }
    }
  ]
}
```

That payload lets the application reconstruct rich chat windows, tool calls,
reasoning panels, attachments, citations, and custom data parts. It does not
commit the template to one UI renderer.

## Reasoning Persistence

Only persist reasoning that is explicitly exposed as a safe model output, AI SDK
visible reasoning part, or safe product-authored summary. Do not persist hidden
chain-of-thought, raw provider internals, debug traces, or unredacted reasoning
artifacts.

If a provider exposes reasoning parts through the AI SDK, treat those parts as
displayable model output and still apply the same redaction and tenant rules as
normal assistant content. If a product needs private internal deliberation,
store a sanitized summary or structured step record instead of raw reasoning.
Persist enough provenance to distinguish provider-visible reasoning,
product-authored summaries, and agent step summaries.

## Renderer Boundary

AI Elements and custom JSON renderers are consumers of the persisted protocol.
They are not the durable protocol themselves.

Recommended browser rendering order:

1. AI Elements `Message` and `Conversation` for standard chat views.
2. AI Elements `MessageResponse` for AI-generated markdown outside chat.
3. Custom renderers only when the product needs a specialized view over known
   message parts.

AI Elements should live in a React surface such as `apps/web` or a UI package
when multiple apps need the same components. `packages/chat` should not import
React components.

## Streaming Rule

Committed messages are immutable. Streaming output is mutable until the final
assistant message is committed.

```text
request starts
  -> create conversation stream/session row
  -> stream UI message chunks to the client
  -> collect final UI message parts
  -> create immutable conversation_message
  -> close stream/session row
```

If streaming fails before completion, record the stream failure and leave the
conversation without a partial committed assistant message. Product UX may show
failed stream state, but durable transcript history should stay clean.

Approval-required agent tools are also stream state until resolved. The AI SDK
emits `tool-approval-request` parts for UI approval, and the server resumes the
same agent loop with a `tool-approval-response` tool message. The durable agent
ledger links both sides through `toolCallId`; the committed chat transcript
should still wait for the final assistant message.

## Server Shape

The server route that powers browser chat should use the AI SDK UI message
stream format, not a plain text stream.

Useful AI SDK primitives:

- `validateUIMessages` to validate client-provided UI message arrays.
- `convertToModelMessages` to convert UI messages before model execution.
- `createUIMessageStream` for custom UI message streams.
- `toUIMessageStreamResponse` for chat UIs using `useChat`.
- AI SDK agent stream helpers when a `WorkflowAgent` owns the response.

Non-browser clients may use text streams or JSON responses, but browser chat
should preserve UI message parts.

## Persistence Rule

Persist completed message parts as JSON after validation. Do not persist:

- React elements;
- raw provider request/response bodies;
- provider headers;
- API keys;
- cookies;
- hidden chain-of-thought;
- raw provider reasoning internals;
- unredacted documents unless the document package owns that content.

Large payloads should move through storage and be referenced by id, hash, or
source span metadata.

## AI Generation Links

Assistant messages produced by model execution should link to the durable
`ai_generations` row when available.

The link is useful for:

- model/provider traceability;
- token and latency accounting;
- replay and evals;
- audit timelines;
- debugging a specific assistant turn.

`aiGenerationId` can be nullable at the schema level, but service logic should
require it when the message source is AI-generated through `packages/ai`.
