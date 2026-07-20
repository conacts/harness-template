import { Data } from "effect"

export class EmailInputError extends Data.TaggedError("EmailInputError")<{
  readonly issues: ReadonlyArray<{
    readonly message: string
    readonly path: ReadonlyArray<number | string>
  }>
  readonly message: string
  readonly operation: "sendOrganizationInvitation"
}> {
  constructor(args: {
    readonly issues: ReadonlyArray<{
      readonly message: string
      readonly path: ReadonlyArray<number | string>
    }>
  }) {
    super({
      ...args,
      message: "Organization invitation email input is invalid.",
      operation: "sendOrganizationInvitation",
    })
  }
}

export class EmailConfigurationError extends Data.TaggedError("EmailConfigurationError")<{
  readonly message: string
  readonly missingKeys: ReadonlyArray<"EMAIL_DELIVERY_MODE" | "RESEND_API_KEY" | "RESEND_FROM">
  readonly operation: "sendOrganizationInvitation"
  readonly retryable: false
}> {
  constructor(args: {
    readonly missingKeys: ReadonlyArray<"EMAIL_DELIVERY_MODE" | "RESEND_API_KEY" | "RESEND_FROM">
  }) {
    super({
      ...args,
      message: "Email delivery is not configured for this runtime.",
      operation: "sendOrganizationInvitation",
      retryable: false,
    })
  }
}

export class EmailTemplateRenderError extends Data.TaggedError("EmailTemplateRenderError")<{
  readonly message: string
  readonly operation: "sendOrganizationInvitation"
  readonly retryable: false
}> {
  constructor() {
    super({
      message: "Organization invitation email rendering failed.",
      operation: "sendOrganizationInvitation",
      retryable: false,
    })
  }
}

export class EmailProviderError extends Data.TaggedError("EmailProviderError")<{
  readonly message: string
  readonly operation: "sendOrganizationInvitation"
  readonly provider: "resend"
  readonly providerCode: string
  readonly retryable: boolean
  readonly statusCode?: number
}> {
  constructor(args: {
    readonly providerCode: string
    readonly retryable: boolean
    readonly statusCode?: number
  }) {
    super({
      ...args,
      message: "Email provider rejected the organization invitation delivery.",
      operation: "sendOrganizationInvitation",
      provider: "resend",
    })
  }
}

export type EmailDeliveryError =
  | EmailConfigurationError
  | EmailInputError
  | EmailProviderError
  | EmailTemplateRenderError
