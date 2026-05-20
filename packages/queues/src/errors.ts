import { TaggedError } from "better-result"

export class QueueEventInvalidError extends TaggedError("QueueEventInvalidError")<{
  issues: Array<{
    message: string
    path: Array<number | string>
  }>
  message: string
}>() {
  constructor(args: {
    issues: Array<{
      message: string
      path: Array<number | string>
    }>
  }) {
    super({
      ...args,
      message: "Queue event payload does not match the shared envelope contract.",
    })
  }
}

export class QueueEventUnhandledError extends TaggedError("QueueEventUnhandledError")<{
  event: string
  message: string
}>() {
  constructor(args: { event: string }) {
    super({
      ...args,
      message: `No queue event handler is registered for ${args.event}.`,
    })
  }
}

export class QueuePublishRequestInvalidError extends TaggedError(
  "QueuePublishRequestInvalidError"
)<{
  cause: unknown
  issues: Array<{
    message: string
    path: Array<number | string>
  }>
  message: string
}>() {
  constructor(args: {
    cause: unknown
    issues: Array<{
      message: string
      path: Array<number | string>
    }>
  }) {
    super({
      ...args,
      message: "Queue publish request does not match the shared queue contract.",
    })
  }
}

export class QueuePublishError extends TaggedError("QueuePublishError")<{
  cause: unknown
  message: string
  topicName: string
}>() {
  constructor(args: { cause: unknown; topicName: string }) {
    super({
      ...args,
      message: `Failed to publish queue event to ${args.topicName}.`,
    })
  }
}

export type QueueError =
  | QueueEventInvalidError
  | QueueEventUnhandledError
  | QueuePublishError
  | QueuePublishRequestInvalidError
