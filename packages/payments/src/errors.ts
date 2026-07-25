import { Schema } from "effect"

import type { AccessError } from "@repo/access"

const paymentsErrorCauseRedacted = "redacted" as const
const paymentsErrorCauseSchema = Schema.Literal(paymentsErrorCauseRedacted)

export class PaymentsAuditRecordError extends Schema.TaggedErrorClass<PaymentsAuditRecordError>()(
  "PaymentsAuditRecordError",
  {
    cause: paymentsErrorCauseSchema,
    message: Schema.String,
  }
) {
  constructor(_args: { readonly cause: unknown }) {
    super({
      cause: paymentsErrorCauseRedacted,
      message: "Payments audit event recording failed.",
    })
  }
}

export class PaymentsInputError extends Schema.TaggedErrorClass<PaymentsInputError>()(
  "PaymentsInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {}

export class PaymentsLinkMismatchError extends Schema.TaggedErrorClass<PaymentsLinkMismatchError>()(
  "PaymentsLinkMismatchError",
  {
    leftResourceId: Schema.String,
    leftResourceType: Schema.String,
    message: Schema.String,
    rightResourceId: Schema.String,
    rightResourceType: Schema.String,
  }
) {
  constructor(args: {
    readonly leftResourceId: string
    readonly leftResourceType: string
    readonly rightResourceId: string
    readonly rightResourceType: string
  }) {
    super({
      ...args,
      message: `Billing ${args.leftResourceType} ${args.leftResourceId} does not belong to ${args.rightResourceType} ${args.rightResourceId}.`,
    })
  }
}

export class PaymentsNotFoundError extends Schema.TaggedErrorClass<PaymentsNotFoundError>()(
  "PaymentsNotFoundError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly resourceId: string; readonly resourceType: string }) {
    super({
      ...args,
      message: `Billing ${args.resourceType} ${args.resourceId} was not found.`,
    })
  }
}

export class PaymentsStateError extends Schema.TaggedErrorClass<PaymentsStateError>()(
  "PaymentsStateError",
  {
    action: Schema.String,
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
    status: Schema.String,
  }
) {
  constructor(args: {
    readonly action: string
    readonly resourceId: string
    readonly resourceType: string
    readonly status: string
  }) {
    super({
      ...args,
      message: `Billing ${args.resourceType} ${args.resourceId} cannot be ${args.action} from status ${args.status}.`,
    })
  }
}

export class PaymentsRepositoryError extends Schema.TaggedErrorClass<PaymentsRepositoryError>()(
  "PaymentsRepositoryError",
  {
    cause: paymentsErrorCauseSchema,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      cause: paymentsErrorCauseRedacted,
      message: `Payments repository operation failed: ${args.operation}.`,
      operation: args.operation,
    })
  }
}

export class PaymentsProviderError extends Schema.TaggedErrorClass<PaymentsProviderError>()(
  "PaymentsProviderError",
  {
    cause: paymentsErrorCauseSchema,
    message: Schema.String,
    operation: Schema.String,
    provider: Schema.String,
    providerCode: Schema.NullOr(Schema.String),
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly provider?: string
    readonly providerCode?: string | null
  }) {
    super({
      cause: paymentsErrorCauseRedacted,
      message: `Payments provider operation failed: ${args.operation}.`,
      operation: args.operation,
      provider: args.provider ?? "stripe",
      providerCode: args.providerCode ?? null,
    })
  }
}

export class PaymentsWebhookVerificationError extends Schema.TaggedErrorClass<PaymentsWebhookVerificationError>()(
  "PaymentsWebhookVerificationError",
  {
    cause: paymentsErrorCauseSchema,
    message: Schema.String,
    provider: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly provider?: string }) {
    super({
      cause: paymentsErrorCauseRedacted,
      message: "Stripe webhook verification failed.",
      provider: args.provider ?? "stripe",
    })
  }
}

export type PaymentsServiceError =
  | AccessError
  | PaymentsAuditRecordError
  | PaymentsInputError
  | PaymentsLinkMismatchError
  | PaymentsNotFoundError
  | PaymentsProviderError
  | PaymentsRepositoryError
  | PaymentsStateError
  | PaymentsWebhookVerificationError
