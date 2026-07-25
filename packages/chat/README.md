# @repo/chat

Durable AI chat primitives and Vercel Chat SDK integration boundaries
for the harness template.

This package is intentionally split into two import boundaries:

- the application-owned chat ledger that will persist chats,
  immutable messages, stream state, attachments, citations, and AI/agent links
  through the root `@repo/chat` export;
- a thin wrapper around Vercel Chat SDK for platform chat runtime behavior under
  `@repo/chat/sdk`.

The package shell and Chat SDK wrapper are in place. The durable DB schema lives
in `packages/db` and is owned operationally by future `packages/chat`
repository/service slices.

## Scope

This package should own:

- package-specific typed errors;
- durable chat vocabulary;
- Effect-backed service behavior;
- Vercel Chat SDK configuration and factory helpers under `src/sdk/` and the
  `@repo/chat/sdk` subpath;
- memory-backed Chat SDK state helpers for tests and local shell behavior;
- reusable test builders and factories under `src/testing/`.

This package should not own HTTP routes, CLI commands, app process wiring, or
product-specific behavior unless this package is explicitly the reusable owner.
It should also not import concrete platform adapters until an app owns the
matching webhook and credential contract.

## Service Surface

Use `createChatService` for durable ledger behavior. The service exposes health
and chat ledger operations only:

```ts
import { createChatService, type ChatOrganizationContext } from "@repo/chat"
import { Effect } from "effect"

const program = Effect.gen(function* () {
  const service = createChatService()
  const context = {
    actor: {
      id: "user_123",
      type: "user",
    },
    authorization: {
      actor: {
        organizationId: "org_123",
        type: "user",
        userId: "user_123",
      },
      permissionGrants: [
        {
          permissions: ["create"],
          resource: "chat",
        },
        {
          permissions: ["create"],
          resource: "chat_message",
        },
      ],
    },
    organizationId: "org_123",
  } satisfies ChatOrganizationContext

  const chat = yield* service.createChatEffect(context, {
    ownerUserId: "user_123",
    title: "Evidence review",
  })

  yield* service.postChatMessageEffect(context, {
    chatId: chat.id,
    parts: [{ type: "text", text: "Summarize this evidence." }],
    role: "user",
    source: "human",
  })
})
```

The default SDK state is `@chat-adapter/state-memory`, which is appropriate for
tests and local shell behavior only. Production platform chat should explicitly
choose Redis, Postgres, or another supported Chat SDK state adapter when we add
real platform webhooks.

## Chat SDK Wrapper

`src/sdk/` is a thin Effect wrapper around Vercel Chat SDK. Import SDK helpers
from `@repo/chat/sdk`; the root `@repo/chat` export and `ChatService` stay
focused on the durable ledger so API and package consumers do not pull platform
runtime adapters or lifecycle methods into the domain service. The subpath
exposes:

- `createChatSdkConfig` for validated config
  creation with memory state by default;
- `createMemoryChatStateEffect` for tests and local development only;
- `createChatSdkEffect` for lazy Chat SDK construction;
- `registerChatSdkHandlersEffect` for controlled handler registration;
- `initializeChatSdkEffect` and `shutdownChatSdkEffect` for lifecycle control;
- `toAiMessagesEffect` for the later platform-history-to-AI-SDK-message
  conversion path.

Platform adapters should be supplied through `createAdapters` when credentials
or provider clients are involved. That keeps Slack, Teams, Discord, GitHub,
Linear, and other adapter credential validation out of module import time. Do
not expose raw credentials through the config object or package exports.

The memory state adapter is intentionally not production durable state. It is
for tests, local shell workflows, and adapter-free package behavior. The
production state adapter decision is deferred until we choose the real platform
webhook surface, likely Redis or Postgres.

Vercel Chat SDK 4.34 supports AI SDK v7, so this package aligns with the stable
AI SDK version used by the AI, agents, and tools packages. Do not import raw
`ai` or `@ai-sdk/*` types into the durable ledger; use repo-owned message part
schemas and convert platform/chat history at the SDK or agent runtime boundary.

## Durable Ledger

The durable ledger tables are:

- `chat`
- `chat_participant`
- `chat_message`
- `chat_message_attachment`
- `chat_message_citation`
- `chat_stream`

Chats are organization-scoped and owned by one user. They can be private
or visible to the organization. A user continuing from an organization-visible
chat should fork the chat instead of mutating the original
transcript.

Service writes receive an explicit organization context, verify parent records
inside that organization before child writes, validate message parts at runtime,
and generate IDs internally. Committed messages are append-only; there is no
message update surface. AI-sourced messages must include an `aiGenerationId`.
Audit writes are required and failures fail loudly.

Do not write chat child rows directly from product code. Child tables
duplicate `organizationId` and `workspaceId` for cleanup, audit, and debugging,
but nullable workspace consistency is currently enforced by `packages/chat`
service/repository methods rather than by every possible composite database
constraint. If future code needs lower-level imports, add the missing composite
constraints first and prove them with DB-backed tests.

Package-local lifecycle audit actions are:

- `chat.created`
- `chat.archived`
- `chat.participant.added`
- `chat.message.posted`
- `chat.citation.recorded`
- `chat.stream.started`
- `chat.stream.completed`
- `chat.stream.failed`
- `chat.stream.canceled`

On the default DB-backed path, audited lifecycle writes use the package-local
transaction runner under `src/service/transactions/`. Chat creation, archive,
participant add, message append, citation record, and stream start/complete/
fail/cancel commit or roll back their ledger row changes with the required
audit event. Custom repository or audit-service injection uses the direct runner
for tests and adapters, but it does not open a database transaction.

## Transaction Matrix

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Create chat | `createChatEffect` | transactional | `chat`, `audit_event` | none |
| Archive chat | `archiveChatEffect` | transactional | `chat`, `audit_event` | none |
| Add participant | `addChatParticipantEffect` | transactional | `chat_participant`, `audit_event` | none |
| Post message | `postChatMessageEffect` | transactional | `chat_message`, `audit_event` | AI/agent work before message commit |
| Record citation | `recordChatMessageCitationEffect` | transactional | `chat_message_citation`, `audit_event` | citation source validation before or during service call |
| Start stream | `startChatStreamEffect` | transactional | `chat_stream`, `audit_event` | Chat SDK/runtime stream starts after commit |
| Complete stream | `completeChatStreamEffect` | transactional | `chat_stream`, `audit_event` | streaming work before completion commit |
| Fail stream | `failChatStreamEffect` | transactional | `chat_stream`, `audit_event` | streaming failure captured before failure commit |
| Cancel stream | `cancelChatStreamEffect` | transactional | `chat_stream`, `audit_event` | cancellation request before cancel commit |
| Attach resource | `attachChatMessageResourceEffect` | direct ledger write | `chat_message_attachment` | no required audit event yet |
| Read transcript | `getChatEffect`, `listChatsEffect`, `getChatTranscriptEffect` | read-only | none | none |

Keep Chat SDK platform adapters, AI model calls, agent runtime loops, queues,
workflows, and webhook handling outside this transaction runner. Message
attachments remain direct ledger writes for now because they do not currently
emit a required audit event.

## Repository

`src/repository/` owns the Drizzle-backed ledger boundary. It scopes every
read and write by `organizationId`, returns typed `ChatRepositoryError`
failures, and exposes transcript assembly without making Chat SDK state durable.
Repository implementation helpers stay out of the root `@repo/chat` export so
application code consumes the service boundary instead of reaching into storage
details.

Tests can use `createMemoryChatRepository` from `@repo/chat/testing`. The memory
repository mirrors the Drizzle repository's organization scoping and deterministic
ordering so future service tests can run without a database.

## Domain Types

`src/chat.ts` is the package domain contract. It exports chat constants,
record schemas, command input schemas, transcript types, and ID helpers. Service
and repository slices should reuse those types instead of defining local chat
payload shapes.

Keep expected failures in `src/errors.ts`, and prefer package-specific error
wrappers when downstream providers, audit, queues, or repositories fail.
