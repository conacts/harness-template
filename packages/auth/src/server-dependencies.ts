import { Context, Layer } from "effect"

import type { ManagedApiKeyAuthApi } from "./managed-api-keys.js"
import type { VerifyApiKeyAuthApi } from "./verify-api-key.js"

export type AuthServerDependencies = {
  readonly managedApiKeyAuthApi: ManagedApiKeyAuthApi
  readonly verifyApiKeyAuthApi: VerifyApiKeyAuthApi
}

export class ManagedApiKeyAuthApiService extends Context.Service<
  ManagedApiKeyAuthApiService,
  ManagedApiKeyAuthApi
>()("auth.server.managedApiKeyAuthApi") {}

export class VerifyApiKeyAuthApiService extends Context.Service<
  VerifyApiKeyAuthApiService,
  VerifyApiKeyAuthApi
>()("auth.server.verifyApiKeyAuthApi") {}

export function createAuthServerDependenciesLayer(dependencies: AuthServerDependencies) {
  return Layer.mergeAll(
    Layer.succeed(ManagedApiKeyAuthApiService)(dependencies.managedApiKeyAuthApi),
    Layer.succeed(VerifyApiKeyAuthApiService)(dependencies.verifyApiKeyAuthApi)
  )
}
