import { Data } from "effect"

export class CronSecretMissingError extends Data.TaggedError("CronSecretMissingError")<{
  readonly message: string
}> {
  constructor() {
    super({
      message: "Cron secret is not configured.",
    })
  }
}

export class CronUnauthorizedError extends Data.TaggedError("CronUnauthorizedError")<{
  readonly message: string
}> {
  constructor() {
    super({
      message: "Unauthorized cron request.",
    })
  }
}

export class CronWorkflowStarterMissingError extends Data.TaggedError(
  "CronWorkflowStarterMissingError"
)<{
  readonly message: string
}> {
  constructor() {
    super({
      message: "Cron workflow starter is not configured.",
    })
  }
}

export class CronWorkflowStartError extends Data.TaggedError("CronWorkflowStartError")<{
  readonly cause: unknown
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Cron workflow failed to start.",
    })
  }
}

export type CronAuthorizationError = CronSecretMissingError | CronUnauthorizedError

export type CronServiceError = CronWorkflowStarterMissingError | CronWorkflowStartError

export type CronRouteError = CronAuthorizationError | CronServiceError
