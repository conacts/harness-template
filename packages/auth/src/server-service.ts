import { Effect } from "effect"

import type { AuthError } from "./errors.js"
import {
  createManagedApiKeyEffect as createManagedApiKeyBaseEffect,
  listManagedApiKeysEffect as listManagedApiKeysBaseEffect,
  revokeManagedApiKeyEffect as revokeManagedApiKeyBaseEffect,
  type CreatedManagedApiKey,
  type CreateManagedApiKeyInput,
  type ListManagedApiKeysInput,
  type ManagedApiKey,
  type ManagedApiKeyAuthApi,
  type ManagedApiKeyDatabase,
  type ManagedApiKeyList,
  type RevokeManagedApiKeyInput,
} from "./managed-api-keys.js"
import type { ApiActorContext } from "./policy.js"
import {
  verifyApiKeyEffect as verifyApiKeyBaseEffect,
  type VerifyApiKeyAuthApi,
  type VerifyApiKeyInput,
} from "./verify-api-key.js"

export type AuthServerManagedApiKeyOptions = {
  readonly database?: ManagedApiKeyDatabase
}

export type AuthServerDependencies = {
  readonly managedApiKeyAuthApi: ManagedApiKeyAuthApi
  readonly verifyApiKeyAuthApi: VerifyApiKeyAuthApi
}

export type AuthServerService = {
  readonly createManagedApiKeyEffect: (
    input: CreateManagedApiKeyInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<CreatedManagedApiKey, AuthError>
  readonly listManagedApiKeysEffect: (
    input: ListManagedApiKeysInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<ManagedApiKeyList, AuthError>
  readonly revokeManagedApiKeyEffect: (
    input: RevokeManagedApiKeyInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<ManagedApiKey, AuthError>
  readonly verifyApiKeyEffect: (
    input: VerifyApiKeyInput
  ) => Effect.Effect<ApiActorContext | null, AuthError>
}

export function createAuthServerService(dependencies: AuthServerDependencies): AuthServerService {
  const createManagedApiKeyEffect = Effect.fn("auth.server.service.createManagedApiKey")(function* (
    input: CreateManagedApiKeyInput,
    options: AuthServerManagedApiKeyOptions = {}
  ) {
    return yield* createManagedApiKeyBaseEffect(input, {
      ...options,
      authApi: dependencies.managedApiKeyAuthApi,
    })
  })
  const listManagedApiKeysEffect = Effect.fn("auth.server.service.listManagedApiKeys")(function* (
    input: ListManagedApiKeysInput,
    options: AuthServerManagedApiKeyOptions = {}
  ) {
    return yield* listManagedApiKeysBaseEffect(input, {
      ...options,
      authApi: dependencies.managedApiKeyAuthApi,
    })
  })
  const revokeManagedApiKeyEffect = Effect.fn("auth.server.service.revokeManagedApiKey")(function* (
    input: RevokeManagedApiKeyInput,
    options: AuthServerManagedApiKeyOptions = {}
  ) {
    return yield* revokeManagedApiKeyBaseEffect(input, {
      ...options,
      authApi: dependencies.managedApiKeyAuthApi,
    })
  })
  const verifyApiKeyEffect = Effect.fn("auth.server.service.verifyApiKey")(function* (
    input: VerifyApiKeyInput
  ) {
    return yield* verifyApiKeyBaseEffect(input, {
      authApi: dependencies.verifyApiKeyAuthApi,
    })
  })

  return {
    createManagedApiKeyEffect,
    listManagedApiKeysEffect,
    revokeManagedApiKeyEffect,
    verifyApiKeyEffect,
  }
}
