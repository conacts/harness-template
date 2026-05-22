import type {
  Adapter,
  ChatConfig as VercelChatConfig,
  ConcurrencyConfig,
  ConcurrencyStrategy,
  Logger,
  LogLevel,
  StateAdapter,
} from "chat"
import { Effect } from "effect"

import { ChatConfigurationError } from "../errors.js"
import { createMemoryChatState } from "./state.js"

export type ChatSdkAdapterMap = Record<string, Adapter>

export type ChatSdkConcurrency = ConcurrencyStrategy | ConcurrencyConfig

export type ChatSdkConfig = VercelChatConfig<ChatSdkAdapterMap>

export type CreateChatSdkConfigOptions = {
  readonly adapters?: ChatSdkAdapterMap
  readonly concurrency?: ChatSdkConcurrency
  readonly dedupeTtlMs?: number
  readonly fallbackStreamingPlaceholderText?: string | null
  readonly logger?: Logger | LogLevel
  readonly state?: StateAdapter
  readonly streamingUpdateIntervalMs?: number
  readonly userName?: string
}

const defaultChatSdkUserName = "harness"
const emptyChatSdkAdapters: ChatSdkAdapterMap = {}

export const createChatSdkConfig = Effect.fn("chat.sdk.config.create")(function* (
  options: CreateChatSdkConfigOptions = {}
) {
  const userName = yield* normalizeUserNameEffect(options.userName ?? defaultChatSdkUserName)

  if (options.dedupeTtlMs !== undefined) {
    yield* validatePositiveIntegerEffect("dedupeTtlMs", options.dedupeTtlMs)
  }

  if (options.streamingUpdateIntervalMs !== undefined) {
    yield* validatePositiveIntegerEffect(
      "streamingUpdateIntervalMs",
      options.streamingUpdateIntervalMs
    )
  }

  return {
    adapters: options.adapters ?? emptyChatSdkAdapters,
    concurrency: options.concurrency,
    dedupeTtlMs: options.dedupeTtlMs,
    fallbackStreamingPlaceholderText: options.fallbackStreamingPlaceholderText,
    logger: options.logger,
    state: options.state ?? createMemoryChatState(),
    streamingUpdateIntervalMs: options.streamingUpdateIntervalMs,
    userName,
  } satisfies ChatSdkConfig
})

const normalizeUserNameEffect = Effect.fn("chat.sdk.config.normalizeUserName")(function* (
  value: string
) {
  const userName = value.trim()

  if (!userName) {
    return yield* Effect.fail(
      new ChatConfigurationError({
        setting: "userName",
        reason: "expected a non-empty bot user name",
      })
    )
  }

  return userName
})

const validatePositiveIntegerEffect = Effect.fn("chat.sdk.config.validatePositiveInteger")(
  function* (setting: string, value: number) {
    if (!Number.isInteger(value) || value <= 0) {
      return yield* Effect.fail(
        new ChatConfigurationError({
          setting,
          reason: "expected a positive integer",
        })
      )
    }
  }
)
