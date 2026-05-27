import { OpenAPIHono } from "@hono/zod-openapi"

import { validationErrorHook } from "../../../middleware/validation.js"

import { createConnectorsApiService } from "../service.js"

import { registerConnectorConnectionRoutes } from "./connections.js"
import { registerConnectorExternalArtifactRoutes } from "./external-artifacts.js"
import { registerConnectorExternalResourceRoutes } from "./external-resources.js"
import { type ConnectorsRouteApp, type CreateConnectorsRoutesOptions } from "./shared.js"
import { registerConnectorSyncJobRoutes } from "./sync-jobs.js"

export function createConnectorsRoutes(options: CreateConnectorsRoutesOptions) {
  const app: ConnectorsRouteApp = new OpenAPIHono({
    defaultHook: validationErrorHook,
  })
  const input = {
    service: options.service ?? createConnectorsApiService(),
    verifyApiKey: options.verifyApiKey,
  }

  registerConnectorConnectionRoutes(app, input)
  registerConnectorSyncJobRoutes(app, input)
  registerConnectorExternalResourceRoutes(app, input)
  registerConnectorExternalArtifactRoutes(app, input)

  return app
}

export type { CreateConnectorsRoutesOptions } from "./shared.js"
