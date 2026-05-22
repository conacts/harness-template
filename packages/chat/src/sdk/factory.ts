import type { Chat as VercelChat } from "chat"
import { Effect } from "effect"

import { ChatConfigurationError, ChatSdkError } from "../errors.js"
import {
  createChatSdkConfig,
  type ChatSdkAdapterMap,
  type CreateChatSdkConfigOptions,
} from "./config.js"
import { registerChatSdkHandlersEffect, type ChatSdkHandlers } from "./handlers.js"

export type ChatSdk = VercelChat<ChatSdkAdapterMap>

export type CreateChatSdkAdapters = () => ChatSdkAdapterMap | Promise<ChatSdkAdapterMap>

export type CreateChatSdkOptions = CreateChatSdkConfigOptions & {
  readonly createAdapters?: CreateChatSdkAdapters
  readonly handlers?: ChatSdkHandlers
  readonly registerSingleton?: boolean
}

export const createChatSdkEffect = Effect.fn("chat.sdk.create")(function* (
  options: CreateChatSdkOptions = {}
) {
  const { createAdapters, handlers, registerSingleton = false, ...configOptions } = options
  const adapters = yield* resolveChatSdkAdaptersEffect({
    adapters: configOptions.adapters,
    createAdapters,
  })
  const config = yield* createChatSdkConfig({
    ...configOptions,
    adapters,
  })
  const Chat = yield* importChatSdkClassEffect()
  const chat = yield* Effect.try({
    try: () => new Chat(config),
    catch: (cause) =>
      new ChatSdkError({
        operation: "create",
        cause,
      }),
  })

  if (handlers) {
    yield* registerChatSdkHandlersEffect(chat, handlers)
  }

  if (registerSingleton) {
    yield* Effect.try({
      try: () => chat.registerSingleton(),
      catch: (cause) =>
        new ChatSdkError({
          operation: "registerSingleton",
          cause,
        }),
    })
  }

  return chat
})

const importChatSdkClassEffect = Effect.fn("chat.sdk.importChatClass")(function* () {
  return yield* Effect.tryPromise({
    try: async () => (await import("chat")).Chat,
    catch: (cause) =>
      new ChatSdkError({
        operation: "importChat",
        cause,
      }),
  })
})

const resolveChatSdkAdaptersEffect = Effect.fn("chat.sdk.adapters.resolve")(function* (options: {
  readonly adapters?: ChatSdkAdapterMap
  readonly createAdapters?: CreateChatSdkAdapters
}) {
  if (options.adapters && options.createAdapters) {
    return yield* Effect.fail(
      new ChatConfigurationError({
        setting: "adapters",
        reason: "expected either adapters or createAdapters, not both",
      })
    )
  }

  if (options.adapters) {
    return options.adapters
  }

  const createAdapters = options.createAdapters

  if (!createAdapters) {
    return {}
  }

  return yield* Effect.tryPromise({
    try: () => Promise.resolve(createAdapters()),
    catch: (cause) =>
      new ChatSdkError({
        operation: "createAdapters",
        cause,
      }),
  })
})

export function initializeChatSdkEffect(chat: ChatSdk): Effect.Effect<void, ChatSdkError> {
  return Effect.tryPromise({
    try: () => chat.initialize(),
    catch: (cause) =>
      new ChatSdkError({
        operation: "initialize",
        cause,
      }),
  })
}

export function shutdownChatSdkEffect(chat: ChatSdk): Effect.Effect<void, ChatSdkError> {
  return Effect.tryPromise({
    try: () => chat.shutdown(),
    catch: (cause) =>
      new ChatSdkError({
        operation: "shutdown",
        cause,
      }),
  })
}
