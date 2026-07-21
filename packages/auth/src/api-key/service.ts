import { Effect } from "effect"

import type { AuthError } from "./errors.js"
import {
  createManagedApiKeyEffect as createManagedApiKeyBaseEffect,
  getManagedApiKeyEffect as getManagedApiKeyBaseEffect,
  listManagedApiKeysEffect as listManagedApiKeysBaseEffect,
  revokeManagedApiKeyEffect as revokeManagedApiKeyBaseEffect,
  updateManagedApiKeyEffect as updateManagedApiKeyBaseEffect,
  type CreatedManagedApiKey,
  type CreateManagedApiKeyInput,
  type GetManagedApiKeyInput,
  type ListManagedApiKeysInput,
  type ManagedApiKey,
  type ManagedApiKeyDatabase,
  type ManagedApiKeyList,
  type RevokeManagedApiKeyInput,
  type UpdateManagedApiKeyInput,
} from "./managed.js"
import type { ApiActorContext } from "./policy.js"
import { verifyApiKeyEffect as verifyApiKeyBaseEffect, type VerifyApiKeyInput } from "./verify.js"
import {
  createAuthServerDependenciesLayer,
  ManagedApiKeyAuthApiService,
  VerifyApiKeyAuthApiService,
  type AuthServerDependencies,
} from "./dependencies.js"

export type AuthServerService = {
  readonly createManagedApiKeyEffect: (
    input: CreateManagedApiKeyInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<CreatedManagedApiKey, AuthError>
  readonly listManagedApiKeysEffect: (
    input: ListManagedApiKeysInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<ManagedApiKeyList, AuthError>
  readonly getManagedApiKeyEffect: (
    input: GetManagedApiKeyInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<ManagedApiKey, AuthError>
  readonly revokeManagedApiKeyEffect: (
    input: RevokeManagedApiKeyInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<ManagedApiKey, AuthError>
  readonly updateManagedApiKeyEffect: (
    input: UpdateManagedApiKeyInput,
    options?: AuthServerManagedApiKeyOptions
  ) => Effect.Effect<ManagedApiKey, AuthError>
  readonly verifyApiKeyEffect: (
    input: VerifyApiKeyInput
  ) => Effect.Effect<ApiActorContext | null, AuthError>
}

export type AuthServerManagedApiKeyOptions = {
  readonly database?: ManagedApiKeyDatabase
  readonly headers?: Headers
}

export function createAuthServerService(dependencies: AuthServerDependencies): AuthServerService {
  const dependenciesLayer = createAuthServerDependenciesLayer(dependencies)

  return {
    createManagedApiKeyEffect: (input, options) =>
      Effect.provide(createManagedApiKeyEffect(input, options), dependenciesLayer),
    listManagedApiKeysEffect: (input, options) =>
      Effect.provide(listManagedApiKeysEffect(input, options), dependenciesLayer),
    getManagedApiKeyEffect: (input, options) =>
      Effect.provide(getManagedApiKeyEffect(input, options), dependenciesLayer),
    revokeManagedApiKeyEffect: (input, options) =>
      Effect.provide(revokeManagedApiKeyEffect(input, options), dependenciesLayer),
    updateManagedApiKeyEffect: (input, options) =>
      Effect.provide(updateManagedApiKeyEffect(input, options), dependenciesLayer),
    verifyApiKeyEffect: (input) => Effect.provide(verifyApiKeyEffect(input), dependenciesLayer),
  }
}

const createManagedApiKeyEffect = Effect.fn("auth.server.service.createManagedApiKey")(function* (
  input: CreateManagedApiKeyInput,
  options: AuthServerManagedApiKeyOptions = {}
) {
  const authApi = yield* ManagedApiKeyAuthApiService

  return yield* createManagedApiKeyBaseEffect(input, {
    ...options,
    authApi,
  })
})

const listManagedApiKeysEffect = Effect.fn("auth.server.service.listManagedApiKeys")(function* (
  input: ListManagedApiKeysInput,
  options: AuthServerManagedApiKeyOptions = {}
) {
  const authApi = yield* ManagedApiKeyAuthApiService

  return yield* listManagedApiKeysBaseEffect(input, {
    ...options,
    authApi,
  })
})

const getManagedApiKeyEffect = Effect.fn("auth.server.service.getManagedApiKey")(function* (
  input: GetManagedApiKeyInput,
  options: AuthServerManagedApiKeyOptions = {}
) {
  const authApi = yield* ManagedApiKeyAuthApiService

  return yield* getManagedApiKeyBaseEffect(input, {
    ...options,
    authApi,
  })
})

const revokeManagedApiKeyEffect = Effect.fn("auth.server.service.revokeManagedApiKey")(function* (
  input: RevokeManagedApiKeyInput,
  options: AuthServerManagedApiKeyOptions = {}
) {
  const authApi = yield* ManagedApiKeyAuthApiService

  return yield* revokeManagedApiKeyBaseEffect(input, {
    ...options,
    authApi,
  })
})

const updateManagedApiKeyEffect = Effect.fn("auth.server.service.updateManagedApiKey")(function* (
  input: UpdateManagedApiKeyInput,
  options: AuthServerManagedApiKeyOptions = {}
) {
  const authApi = yield* ManagedApiKeyAuthApiService

  return yield* updateManagedApiKeyBaseEffect(input, {
    ...options,
    authApi,
  })
})

const verifyApiKeyEffect = Effect.fn("auth.server.service.verifyApiKey")(function* (
  input: VerifyApiKeyInput
) {
  const authApi = yield* VerifyApiKeyAuthApiService

  return yield* verifyApiKeyBaseEffect(input, {
    authApi,
  })
})

export type { AuthServerDependencies } from "./dependencies.js"
