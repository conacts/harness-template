import { Data } from "effect"

export class QueueEventInvalidError extends Data.TaggedError("QueueEventInvalidError")<{
  readonly issues: ReadonlyArray<{
    readonly message: string
    readonly path: ReadonlyArray<number | string>
  }>
  readonly message: string
}> {
  constructor(args: {
    readonly issues: ReadonlyArray<{
      readonly message: string
      readonly path: ReadonlyArray<number | string>
    }>
  }) {
    super({
      ...args,
      message: "Queue event payload does not match the shared envelope contract.",
    })
  }
}

export class QueueEventUnhandledError extends Data.TaggedError("QueueEventUnhandledError")<{
  readonly event: string
  readonly message: string
}> {
  constructor(args: { readonly event: string }) {
    super({
      ...args,
      message: `No queue event handler is registered for ${args.event}.`,
    })
  }
}

export class QueueHandlerError extends Data.TaggedError("QueueHandlerError")<{
  readonly cause: unknown
  readonly event: string
  readonly message: string
  readonly messageId: string
  readonly topicName: string
}> {
  constructor(args: {
    readonly cause: unknown
    readonly event: string
    readonly messageId: string
    readonly topicName: string
  }) {
    super({
      ...args,
      message: `Queue event handler failed for ${args.event}.`,
    })
  }
}

export class QueueClientConfigError extends Data.TaggedError("QueueClientConfigError")<{
  readonly message: string
  readonly missingKey: "VERCEL_REGION"
  readonly operation: string
}> {
  constructor(args: { readonly operation: string }) {
    super({
      ...args,
      message: "VERCEL_REGION is required to create a polling Vercel Queue client.",
      missingKey: "VERCEL_REGION",
    })
  }
}

export class QueuePublishRequestInvalidError extends Data.TaggedError(
  "QueuePublishRequestInvalidError"
)<{
  readonly cause: unknown
  readonly issues: ReadonlyArray<{
    readonly message: string
    readonly path: ReadonlyArray<number | string>
  }>
  readonly message: string
}> {
  constructor(args: {
    readonly cause: unknown
    readonly issues: ReadonlyArray<{
      readonly message: string
      readonly path: ReadonlyArray<number | string>
    }>
  }) {
    super({
      ...args,
      message: "Queue publish request does not match the shared queue contract.",
    })
  }
}

export class QueuePublishError extends Data.TaggedError("QueuePublishError")<{
  readonly cause: unknown
  readonly message: string
  readonly topicName: string
}> {
  constructor(args: { readonly cause: unknown; readonly topicName: string }) {
    super({
      ...args,
      message: `Failed to publish queue event to ${args.topicName}.`,
    })
  }
}

export type QueueError =
  | QueueClientConfigError
  | QueueEventInvalidError
  | QueueEventUnhandledError
  | QueueHandlerError
  | QueuePublishError
  | QueuePublishRequestInvalidError
