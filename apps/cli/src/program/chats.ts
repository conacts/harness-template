import { InvalidArgumentError } from "commander"

import {
  runChatArchive,
  runChatCitationRecord,
  runChatCreate,
  runChatGet,
  runChatList,
  runChatMessageList,
  runChatMessagePost,
  runChatParticipantAdd,
  runChatResourceAttach,
  runChatStreamCancel,
  runChatStreamComplete,
  runChatStreamFail,
  runChatStreamStart,
  type ChatCitationRecordOptions,
  type ChatCreateOptions,
  type ChatListOptions,
  type ChatMessagePostOptions,
  type ChatParticipantAddOptions,
  type ChatResourceAttachOptions,
} from "../commands.js"
import {
  addApiOptions,
  parseInteger,
  parseJson,
  parsePositiveInteger,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

type JsonObject = Record<string, unknown>
type ChatMessageParts = ChatMessagePostOptions["parts"]

export function registerChatCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const chats = program
    .command("chats")
    .description("Exercise chat lifecycle routes through the API.")

  addApiOptions(chats.command("create"))
    .description("Create a chat through the API.")
    .requiredOption("--owner-user-id <id>", "Owning user id.")
    .requiredOption("--title <title>", "Chat title.")
    .option("--workspace-id <id>", "Workspace id.")
    .option("--origin <origin>", "Chat origin.", parseChatOrigin)
    .option("--visibility <visibility>", "Chat visibility.", parseChatVisibility)
    .option("--forked-from-chat-id <id>", "Source chat id for a fork.")
    .action(async (options: ChatCreateCommandOptions) => {
      await writeResult(
        runChatCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          forkedFromChatId: options.forkedFromChatId,
          origin: options.origin,
          ownerUserId: options.ownerUserId,
          title: options.title,
          visibility: options.visibility,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("list"))
    .description("List chats through the API.")
    .option("--owner-user-id <id>", "Owning user id filter.")
    .option("--workspace-id <id>", "Workspace id filter.")
    .option("--status <status>", "Chat status filter.", parseChatStatus)
    .option("--visibility <visibility>", "Chat visibility filter.", parseChatVisibility)
    .option("--limit <count>", "Maximum chats to return.", parsePositiveInteger)
    .action(async (options: ChatListCommandOptions) => {
      await writeResult(
        runChatList({
          ...resolveCommandOptions(commandOptions, program, options),
          limit: options.limit,
          ownerUserId: options.ownerUserId,
          status: options.status,
          visibility: options.visibility,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("get"))
    .description("Get a chat through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .action(async (options: ChatIdCommandOptions) => {
      await writeResult(
        runChatGet({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("archive"))
    .description("Archive a chat through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .action(async (options: ChatIdCommandOptions) => {
      await writeResult(
        runChatArchive({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("add-participant"))
    .description("Add a chat participant through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .requiredOption("--participant-type <type>", "Participant type.", parseParticipantType)
    .option("--user-id <id>", "User participant id.")
    .option("--agent-profile-id <id>", "Agent profile participant id.")
    .option("--display-name <name>", "Participant display name.")
    .option("--workspace-id <id>", "Workspace id.")
    .action(async (options: ChatParticipantAddCommandOptions) => {
      await writeResult(
        runChatParticipantAdd({
          ...resolveCommandOptions(commandOptions, program, options),
          agentProfileId: options.agentProfileId,
          chatId: options.chatId,
          displayName: options.displayName,
          participantType: options.participantType,
          userId: options.userId,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("post-message"))
    .description("Post an immutable chat message through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .requiredOption("--role <role>", "Message role.", parseMessageRole)
    .requiredOption("--source <source>", "Message source.", parseMessageSource)
    .requiredOption("--parts-json <json>", "Message parts JSON array.", parseChatMessageParts)
    .option("--metadata-json <json>", "Message metadata JSON object.", parseJsonObject)
    .option("--ai-generation-id <id>", "Linked AI generation id.")
    .option("--agent-run-id <id>", "Linked agent run id.")
    .option("--workspace-id <id>", "Workspace id.")
    .action(async (options: ChatMessagePostCommandOptions) => {
      await writeResult(
        runChatMessagePost({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          aiGenerationId: options.aiGenerationId,
          chatId: options.chatId,
          metadata: options.metadataJson,
          parts: options.partsJson,
          role: options.role,
          source: options.source,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("list-messages"))
    .description("List chat messages through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .action(async (options: ChatIdCommandOptions) => {
      await writeResult(
        runChatMessageList({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("attach-resource"))
    .description("Attach a resource to a chat message through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .requiredOption("--chat-message-id <id>", "Chat message id.")
    .requiredOption("--resource-type <type>", "Resource type.")
    .requiredOption("--resource-id <id>", "Resource id.")
    .option("--storage-object-id <id>", "Storage object id.")
    .option("--label <label>", "Attachment label.")
    .option("--metadata-json <json>", "Attachment metadata JSON object.", parseJsonObject)
    .option("--workspace-id <id>", "Workspace id.")
    .action(async (options: ChatResourceAttachCommandOptions) => {
      await writeResult(
        runChatResourceAttach({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
          chatMessageId: options.chatMessageId,
          label: options.label,
          metadata: options.metadataJson,
          resourceId: options.resourceId,
          resourceType: options.resourceType,
          storageObjectId: options.storageObjectId,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("record-citation"))
    .description("Record a citation for a chat message through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .requiredOption("--chat-message-id <id>", "Chat message id.")
    .requiredOption("--resource-type <type>", "Cited resource type.")
    .requiredOption("--resource-id <id>", "Cited resource id.")
    .option("--document-id <id>", "Document id.")
    .option("--document-chunk-id <id>", "Document chunk id.")
    .option("--document-source-span-id <id>", "Document source span id.")
    .option("--part-index <index>", "Message part index.", parseInteger)
    .option("--quote-hash <hash>", "Quote hash.")
    .option("--metadata-json <json>", "Citation metadata JSON object.", parseJsonObject)
    .option("--workspace-id <id>", "Workspace id.")
    .action(async (options: ChatCitationRecordCommandOptions) => {
      await writeResult(
        runChatCitationRecord({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
          chatMessageId: options.chatMessageId,
          documentChunkId: options.documentChunkId,
          documentId: options.documentId,
          documentSourceSpanId: options.documentSourceSpanId,
          metadata: options.metadataJson,
          partIndex: options.partIndex,
          quoteHash: options.quoteHash,
          resourceId: options.resourceId,
          resourceType: options.resourceType,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("start-stream"))
    .description("Start a chat stream through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .option("--ai-generation-id <id>", "Linked AI generation id.")
    .option("--agent-run-id <id>", "Linked agent run id.")
    .option("--workspace-id <id>", "Workspace id.")
    .action(async (options: ChatStreamStartCommandOptions) => {
      await writeResult(
        runChatStreamStart({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          aiGenerationId: options.aiGenerationId,
          chatId: options.chatId,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("complete-stream"))
    .description("Complete a chat stream through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .requiredOption("--stream-id <id>", "Chat stream id.")
    .requiredOption("--response-message-id <id>", "Committed response message id.")
    .action(async (options: ChatStreamCompleteCommandOptions) => {
      await writeResult(
        runChatStreamComplete({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
          responseMessageId: options.responseMessageId,
          streamId: options.streamId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("fail-stream"))
    .description("Fail a chat stream through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .requiredOption("--stream-id <id>", "Chat stream id.")
    .requiredOption("--error-message <message>", "Failure message.")
    .option("--error-code <code>", "Failure code.")
    .action(async (options: ChatStreamFailCommandOptions) => {
      await writeResult(
        runChatStreamFail({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
          streamId: options.streamId,
        }),
        stdout
      )
    })

  addApiOptions(chats.command("cancel-stream"))
    .description("Cancel a chat stream through the API.")
    .requiredOption("--chat-id <id>", "Chat id.")
    .requiredOption("--stream-id <id>", "Chat stream id.")
    .action(async (options: ChatStreamCancelCommandOptions) => {
      await writeResult(
        runChatStreamCancel({
          ...resolveCommandOptions(commandOptions, program, options),
          chatId: options.chatId,
          streamId: options.streamId,
        }),
        stdout
      )
    })
}

type ChatCreateCommandOptions = ApiOptionValues &
  Pick<
    ChatCreateOptions,
    "forkedFromChatId" | "origin" | "ownerUserId" | "title" | "visibility" | "workspaceId"
  >

type ChatListCommandOptions = ApiOptionValues &
  Pick<ChatListOptions, "limit" | "ownerUserId" | "status" | "visibility" | "workspaceId">

type ChatIdCommandOptions = ApiOptionValues & {
  chatId: string
}

type ChatParticipantAddCommandOptions = ApiOptionValues &
  Pick<
    ChatParticipantAddOptions,
    "agentProfileId" | "chatId" | "displayName" | "participantType" | "userId" | "workspaceId"
  >

type ChatMessagePostCommandOptions = ApiOptionValues &
  Pick<
    ChatMessagePostOptions,
    "agentRunId" | "aiGenerationId" | "chatId" | "role" | "source" | "workspaceId"
  > & {
    metadataJson?: JsonObject
    partsJson: ChatMessageParts
  }

type ChatResourceAttachCommandOptions = ApiOptionValues &
  Pick<
    ChatResourceAttachOptions,
    | "chatId"
    | "chatMessageId"
    | "label"
    | "resourceId"
    | "resourceType"
    | "storageObjectId"
    | "workspaceId"
  > & {
    metadataJson?: JsonObject
  }

type ChatCitationRecordCommandOptions = ApiOptionValues &
  Pick<
    ChatCitationRecordOptions,
    | "chatId"
    | "chatMessageId"
    | "documentChunkId"
    | "documentId"
    | "documentSourceSpanId"
    | "partIndex"
    | "quoteHash"
    | "resourceId"
    | "resourceType"
    | "workspaceId"
  > & {
    metadataJson?: JsonObject
  }

type ChatStreamStartCommandOptions = ApiOptionValues & {
  agentRunId?: string
  aiGenerationId?: string
  chatId: string
  workspaceId?: string
}

type ChatStreamCompleteCommandOptions = ApiOptionValues & {
  chatId: string
  responseMessageId: string
  streamId: string
}

type ChatStreamFailCommandOptions = ApiOptionValues & {
  chatId: string
  errorCode?: string
  errorMessage: string
  streamId: string
}

type ChatStreamCancelCommandOptions = ApiOptionValues & {
  chatId: string
  streamId: string
}

function parseChatOrigin(value: string): ChatCreateOptions["origin"] {
  return parseEnum(
    value,
    ["user", "agent", "workflow", "system"],
    "Expected origin to be user, agent, workflow, or system."
  )
}

function parseChatVisibility(value: string): ChatCreateOptions["visibility"] {
  return parseEnum(
    value,
    ["private", "organization"],
    "Expected visibility to be private or organization."
  )
}

function parseChatStatus(value: string): NonNullable<ChatListOptions["status"]> {
  return parseEnum(value, ["active", "archived"], "Expected status to be active or archived.")
}

function parseParticipantType(value: string): ChatParticipantAddOptions["participantType"] {
  return parseEnum(
    value,
    ["user", "assistant", "agent", "system"],
    "Expected participant type to be user, assistant, agent, or system."
  )
}

function parseMessageRole(value: string): ChatMessagePostOptions["role"] {
  return parseEnum(
    value,
    ["user", "assistant", "system", "agent", "tool"],
    "Expected role to be user, assistant, system, agent, or tool."
  )
}

function parseMessageSource(value: string): ChatMessagePostOptions["source"] {
  return parseEnum(
    value,
    ["human", "ai", "agent", "system", "tool"],
    "Expected source to be human, ai, agent, system, or tool."
  )
}

function parseChatMessageParts(value: string): ChatMessageParts {
  const parsed = parseJson(value)

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new InvalidArgumentError(
      "Expected a non-empty JSON array of message parts with string type fields."
    )
  }

  const entries: unknown[] = parsed
  const parts: ChatMessageParts = []
  for (const part of entries) {
    if (!isJsonObject(part) || typeof part.type !== "string") {
      throw new InvalidArgumentError(
        "Expected a non-empty JSON array of message parts with string type fields."
      )
    }
    parts.push({ ...part, type: part.type })
  }
  return parts
}

function parseJsonObject(value: string): JsonObject {
  const parsed = parseJson(value)

  if (!isJsonObject(parsed)) {
    throw new InvalidArgumentError("Expected a JSON object.")
  }

  return parsed
}

function parseEnum<const T extends readonly string[]>(
  value: string,
  values: T,
  message: string
): T[number] {
  if (values.includes(value)) {
    return value
  }

  throw new InvalidArgumentError(message)
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
