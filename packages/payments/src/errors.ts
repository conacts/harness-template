import { Schema } from "effect"

export class PaymentsAuditRecordError extends Schema.TaggedErrorClass<PaymentsAuditRecordError>()(
  "PaymentsAuditRecordError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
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

export class PaymentsRepositoryError extends Schema.TaggedErrorClass<PaymentsRepositoryError>()(
  "PaymentsRepositoryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Payments repository operation failed: ${args.operation}.`,
    })
  }
}

export type PaymentsServiceError =
  | PaymentsAuditRecordError
  | PaymentsInputError
  | PaymentsNotFoundError
  | PaymentsRepositoryError
