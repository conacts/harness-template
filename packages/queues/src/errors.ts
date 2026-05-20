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

export type QueueError = QueueEventInvalidError | QueueEventUnhandledError
