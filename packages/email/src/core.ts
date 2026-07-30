export {
  EmailConfigurationError,
  EmailInputError,
  EmailProviderError,
  EmailTemplateRenderError,
} from "./errors.js"
export type { EmailDeliveryError } from "./errors.js"
export type { EmailDeliveryReceipt, EmailTransport, RenderedEmail } from "./providers/types.js"
export {
  EmailService,
  createEmailService,
  createEmailServiceLayer,
  sendOrganizationInvitationEmailEffect,
} from "./service.js"
export type { EmailServiceShape, OrganizationInvitationEmailInput } from "./service.js"
