# @repo/chat

Durable AI chat primitives and Vercel Chat SDK integration boundaries
for the harness template.

This package is intentionally split into three import boundaries:

- the application-owned chat ledger that will persist chats,
  immutable messages, stream state, attachments, citations, and AI/agent links
  through the root `@repo/chat` export;
- explicit Documents, Evidence, and Storage owner composition through
  `@repo/chat/owner-validation`; and
- a thin wrapper around Vercel Chat SDK for platform chat runtime behavior under
  `@repo/chat/sdk`.

The root and `@repo/chat/testing` entry points are provider-neutral. Importing
either one does not evaluate Documents, Evidence, Storage, AI, their provider
SDKs, or their environment contracts.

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

## Persistence Composition

`createChatService` exposes three persistence modes with different guarantees:

| Mode | Selection | Lifecycle guarantee |
|---|---|---|
| `database` | Default when `persistenceMode` is omitted | Chat and Audit repositories share the package-owned database transaction, so the ledger write and required audit event commit or roll back together. |
| `direct` | Explicit `persistenceMode: "direct"` | Required Audit still fails loudly, but the composition is non-atomic. If Audit fails after Chat succeeds, the Chat write remains. |
| `custom-transaction` | Explicit mode plus `getRepository` and `runLifecycleTransactionEffect` | The caller owns and must prove atomicity. The runner supplies the transaction-scoped Chat repository and Audit service used by the lifecycle callback. |

Direct and custom-transaction composition must resolve a stable root Chat
logical store. The root repository and a lifecycle-callback repository do not
need to be the same adapter object, but their reads and writes must remain
aligned. Returning a fresh isolated memory repository from each
`getRepository` call is invalid because service methods can perform root
preflight reads before resolving lifecycle dependencies.

The lifecycle callback receives only the Chat methods needed for audited state
transitions, plus the Audit service supplied for that callback. General
transcript reads, attachments, and linked-resource owner validation stay on the
root repository or owning package boundary.

This provider-free setup is useful for package trials, tests, and ignored
experiments:

```ts
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createChatService } from "@repo/chat"
import { createMemoryChatRepository } from "@repo/chat/testing"

const chatRepository = createMemoryChatRepository()
const auditRepository = createMemoryAuditEventRepository()
const auditService = createAuditService({
  getRepository: () => auditRepository,
})

const chatService = createChatService({
  audit: auditService,
  getRepository: () => chatRepository,
  persistenceMode: "direct",
})
```

Use the default database mode when a retained Chat write after an Audit failure
is unacceptable. Use custom-transaction mode only when the supplied runner and
root repository alignment have focused tests proving the intended guarantee.

## Owner Validation Composition

`createChatService` defaults to provider-neutral, fail-closed link validators.
Unknown application resource types remain extensible, but supported Documents,
Evidence, Storage, AI-generation, and Agent-run links require an explicit owner
reader before Chat writes them.

Application/server composition imports the owner-backed resource adapter
deliberately:

```ts
import { createAgentRunTargetReader, createAgentsService } from "@repo/agents"
import { createAiGenerationReader } from "@repo/ai"
import { createChatExecutionLinkValidator, createChatService } from "@repo/chat"
import { createOwnerPackageChatLinkedResourceValidator } from "@repo/chat/owner-validation"

const agents = createAgentsService()
const chat = createChatService({
  executionLinks: createChatExecutionLinkValidator({
    agentRuns: createAgentRunTargetReader(agents),
    aiGenerations: createAiGenerationReader(),
  }),
  linkedResources: createOwnerPackageChatLinkedResourceValidator(),
})
```

The explicit subpath is the only Chat entry point that imports Documents,
Evidence, or Storage. Tests and provider-free consumers may instead inject the
narrow `ChatLinkedResourceValidator` and execution-link reader ports directly.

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
audit event. Direct mode is an explicit fail-loud/non-atomic opt-in. Custom
transaction mode delegates atomicity to the supplied runner, which must provide
the transaction-scoped Chat repository and Audit service.

## Transaction Matrix

| Transition | Service Method | Lifecycle Callback | Outside The Callback |
|---|---|---|---|
| Create chat | `createChatEffect` | fork parent/workspace checks, `chat` write, and required Audit | authorization and input normalization |
| Archive chat | `archiveChatEffect` | authoritative Chat/state checks, `chat` write, and required Audit | authorization and input normalization |
| Add participant | `addChatParticipantEffect` | authoritative Chat/workspace checks, `chat_participant` write, and required Audit | authorization and input normalization |
| Post message | `postChatMessageEffect` | authoritative Chat/workspace rechecks, `chat_message` write, and required Audit | AI/agent execution, execution-link validation, authorization, and root preflight |
| Record citation | `recordChatMessageCitationEffect` | authoritative Chat/message/workspace rechecks, message part-index revalidation, `chat_message_citation` write, and required Audit | authorization, root preflight, and Documents/Evidence/Storage owner validation |
| Start stream | `startChatStreamEffect` | authoritative Chat recheck, `chat_stream` write, and required Audit | Chat SDK/runtime work, authorization, and root preflight |
| Complete stream | `completeChatStreamEffect` | authoritative Chat/message/stream checks, `chat_stream` write, and required Audit | streaming work, authorization, and input normalization |
| Fail stream | `failChatStreamEffect` | authoritative Chat/stream checks, `chat_stream` write, and required Audit | streaming failure handling, authorization, and input normalization |
| Cancel stream | `cancelChatStreamEffect` | authoritative Chat/stream checks, `chat_stream` write, and required Audit | cancellation handling, authorization, and input normalization |
| Attach resource | `attachChatMessageResourceEffect` | none | owner validation and unaudited root Chat repository write |
| Read transcript | `getChatEffect`, `listChatsEffect`, `getChatTranscriptEffect` | none | root Chat repository read |

Citation recording has a fixed two-phase order: authorize; use the root Chat
repository to preflight the Chat, message, and workspace and validate the
message part index; validate the linked owner through Documents, Evidence, or
Storage; then enter the lifecycle callback, repeat the authoritative Chat,
message, and workspace checks and message part-index validation, write the
citation, and record Audit. This avoids provider or cross-package owner calls
inside a database transaction without trusting stale parent state.

Keep execution-link validation, Chat SDK platform adapters, AI model calls,
agent runtime loops, provider calls, queues, workflows, and webhook handling
outside this transaction runner. Message attachments remain unaudited root
Chat repository writes in every persistence mode because they do not currently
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
