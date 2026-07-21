import type { OpenAPIHono } from "@hono/zod-openapi"

import type { ApiAuthVariables, ApiKeyVerifier } from "../../../middleware/api-key-auth.js"
import { jsonResponse } from "../../../openapi.js"
import { errorResponseSchema } from "../../../schemas.js"

import { connectorMaterializationErrorResponseSchema } from "../schemas.js"
import type { ConnectorsApiService } from "../service.js"

export type CreateConnectorsRoutesOptions = {
  readonly service?: ConnectorsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

export type ConnectorsRouteApp = OpenAPIHono<{
  Variables: ApiAuthVariables
}>

export type ConnectorsRouteRegistrationInput = {
  readonly service: ConnectorsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

export const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]

export const createConnectionPermissions = {
  connector_connection: ["create"],
}
export const readConnectionPermissions = {
  connector_connection: ["read"],
}
export const updateConnectionPermissions = {
  connector_connection: ["update"],
}
export const startSyncPermissions = {
  connector_external_resource: ["create"],
  connector_sync_job: ["create"],
}
export const readExternalResourcePermissions = {
  connector_external_resource: ["read"],
}
export const fetchArtifactPermissions = {
  connector_external_artifact: ["create"],
}
export const materializeConnectorPermissions = {
  connector_external_artifact: ["create"],
  document_version: ["create"],
  storage_object: ["create"],
}

export const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
export const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
export const connectorForbiddenResponse = jsonResponse(
  "The API key cannot access the requested organization.",
  errorResponseSchema
)
export const connectorNotFoundResponse = jsonResponse(
  "The requested connector resource does not exist for the current organization.",
  errorResponseSchema
)
export const connectorConflictResponse = jsonResponse(
  "The connector operation conflicts with the current resource state.",
  errorResponseSchema
)
export const connectorProviderFailureResponse = jsonResponse(
  "The connector provider operation failed.",
  errorResponseSchema
)
export const connectorUnexpectedFailureResponse = jsonResponse(
  "The connector operation failed unexpectedly.",
  errorResponseSchema
)
export const connectorMaterializationFailureResponse = jsonResponse(
  "The connector materialization failed. A recovery object id is returned when reconciliation is required.",
  connectorMaterializationErrorResponseSchema
)
