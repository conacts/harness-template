import { HTTPException } from "hono/http-exception"
import type { ContentfulStatusCode } from "hono/utils/http-status"

export const apiErrorCodes = [
  "API_KEY_FORBIDDEN",
  "API_KEY_INVALID",
  "API_KEY_MISSING",
  "AI_AUDIT_FAILED",
  "AI_CONFIGURATION_FAILED",
  "AI_GENERATION_NOT_FOUND",
  "AI_NOT_IMPLEMENTED",
  "AI_ORGANIZATION_FORBIDDEN",
  "AI_OUTPUT_VALIDATION_FAILED",
  "AI_PROVIDER_FAILED",
  "AI_REPOSITORY_FAILED",
  "AI_VALIDATION_FAILED",
  "AGENT_AUDIT_FAILED",
  "AGENT_INVALID_STATE",
  "AGENT_LINK_MISMATCH",
  "AGENT_ORGANIZATION_REQUIRED",
  "AGENT_REPOSITORY_FAILED",
  "AGENT_RESOURCE_NOT_FOUND",
  "AGENT_SCOPE_MISMATCH",
  "AGENT_TOOL_APPROVAL_REQUIRED",
  "AGENT_TOOL_PERMISSION_DENIED",
  "AGENT_TOOL_REGISTRY_FAILED",
  "AGENT_VALIDATION_FAILED",
  "CHAT_AUDIT_FAILED",
  "CHAT_CONFIGURATION_FAILED",
  "CHAT_INVALID_STATE",
  "CHAT_ORGANIZATION_REQUIRED",
  "CHAT_REPOSITORY_FAILED",
  "CHAT_RESOURCE_NOT_FOUND",
  "CHAT_SDK_FAILED",
  "CHAT_VALIDATION_FAILED",
  "CRON_SECRET_MISSING",
  "CRON_UNAUTHORIZED",
  "CRON_WORKFLOW_START_FAILED",
  "CRON_WORKFLOW_STARTER_MISSING",
  "DOCUMENT_AUDIT_FAILED",
  "DOCUMENT_ORGANIZATION_FORBIDDEN",
  "DOCUMENT_PARSE_RESULT_INVALID",
  "DOCUMENT_PARSE_RUN_STATE",
  "DOCUMENT_PARSER_FAILED",
  "DOCUMENT_REPOSITORY_FAILED",
  "DOCUMENT_RESOURCE_NOT_FOUND",
  "DOCUMENT_STORAGE_OBJECT_FAILED",
  "DOCUMENT_STORAGE_OBJECT_NOT_FOUND",
  "DOCUMENT_VALIDATION_FAILED",
  "DOCUMENT_VERSION_CONTENT_MISMATCH",
  "EVIDENCE_AUDIT_RECORD_FAILED",
  "EVIDENCE_CLAIM_UNCHANGED",
  "EVIDENCE_CITATION_CONFLICT",
  "EVIDENCE_ORGANIZATION_FORBIDDEN",
  "EVIDENCE_REPOSITORY_FAILED",
  "EVIDENCE_RESOURCE_NOT_FOUND",
  "EVIDENCE_VALIDATION_FAILED",
  "HTTP_ERROR",
  "INTERNAL_SERVER_ERROR",
  "NOT_FOUND",
  "WORKSPACE_AUDIT_RECORD_FAILED",
  "WORKSPACE_QUEUE_PUBLISH_FAILED",
  "WORKSPACE_NOT_FOUND",
  "WORKSPACE_ORGANIZATION_FORBIDDEN",
  "WORKSPACE_ORGANIZATION_REQUIRED",
  "WORKSPACE_REPOSITORY_FAILED",
  "WORKSPACE_SLUG_CONFLICT",
  "WORKSPACE_UPDATE_EMPTY",
  // Generator insertion point: API error codes.
  "VALIDATION_FAILED",
] as const

export type ApiErrorCode = (typeof apiErrorCodes)[number]

export type ApiErrorBody = {
  code: ApiErrorCode
  details?: unknown
  error: string
}

export type ApiErrorOptions = {
  details?: unknown
}

export class ApiError extends HTTPException {
  readonly code: ApiErrorCode
  readonly details?: unknown

  constructor(
    status: ContentfulStatusCode,
    code: ApiErrorCode,
    message: string,
    options: ApiErrorOptions = {}
  ) {
    super(status, { message })
    this.code = code
    this.details = options.details
  }
}

export function createApiErrorBody(
  code: ApiErrorCode,
  error: string,
  options: ApiErrorOptions = {}
): ApiErrorBody {
  const body: ApiErrorBody = {
    code,
    error,
  }

  if (options.details !== undefined) {
    body.details = options.details
  }

  return body
}
