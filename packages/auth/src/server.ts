import { Effect } from "effect"
import { db } from "@repo/db/client"

import { auth } from "./better-auth.js"
import { runPromiseEffectOrThrow } from "./effect.js"
import {
  type CreateManagedApiKeyInput,
  type GetManagedApiKeyInput,
  type ListManagedApiKeysInput,
  type ManagedApiKeyAuthApi,
  type ManagedApiKeyEffectOptions,
  type RevokeManagedApiKeyInput,
  type UpdateManagedApiKeyInput,
} from "./api-key/managed.js"
import {
  type VerifyApiKeyAuthApi,
  type VerifyApiKeyEffectOptions,
  type VerifyApiKeyInput,
} from "./api-key/verify.js"
import { createAuthServerService, type AuthServerService } from "./api-key/service.js"
import {
  createOrganizationApiKeyService,
  type CreateOrganizationApiKeyInput,
  type OrganizationApiKeyRequestContext,
  type RevokeOrganizationApiKeyInput,
  type UpdateOrganizationApiKeyInput,
} from "./api-key/product.js"
import type { UserActorContext } from "./actor.js"
import {
  resolveApplicationSessionContextEffect as resolveApplicationSessionContextBaseEffect,
  type ApplicationContextAuthApi,
  type ApplicationSessionContextResolver,
} from "./session/application-context.js"
import {
  resolveSessionActorEffect as resolveSessionActorBaseEffect,
  type SessionAuthApi,
  type SessionMembershipReader,
} from "./session/resolve.js"
import { createSessionMembershipReader } from "./session/reader.js"
import type { SessionActorResolverInput } from "./actor.js"

export { auth }
export { isTrustedAppRequestOrigin } from "./trusted-request-origin.js"
export { createAuthServerService } from "./api-key/service.js"
export {
  createAuthServerDependenciesLayer,
  ManagedApiKeyAuthApiService,
  VerifyApiKeyAuthApiService,
} from "./api-key/dependencies.js"
export type {
  AuthServerDependencies,
  AuthServerManagedApiKeyOptions,
  AuthServerService,
} from "./api-key/service.js"

export const authServerService = createAuthServerService({
  managedApiKeyAuthApi: auth.api,
  verifyApiKeyAuthApi: auth.api,
})
export const organizationApiKeyService = createOrganizationApiKeyService({
  managedApiKeys: authServerService,
})

const sessionMembershipReader = createSessionMembershipReader(db)

export async function createManagedApiKey(
  input: CreateManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  return runPromiseEffectOrThrow(createManagedApiKeyEffect(input, options))
}

export const createManagedApiKeyEffect = Effect.fn("auth.server.managedApiKeys.create")(function* (
  input: CreateManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const service = createManagedApiKeyService(options.authApi)

  return yield* service.createManagedApiKeyEffect(input, {
    database: options.database,
  })
})

export async function listManagedApiKeys(
  input: ListManagedApiKeysInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  return runPromiseEffectOrThrow(listManagedApiKeysEffect(input, options))
}

export async function getManagedApiKey(
  input: GetManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  return runPromiseEffectOrThrow(getManagedApiKeyEffect(input, options))
}

export const getManagedApiKeyEffect = Effect.fn("auth.server.managedApiKeys.get")(function* (
  input: GetManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const service = createManagedApiKeyService(options.authApi)

  return yield* service.getManagedApiKeyEffect(input, {
    headers: options.headers,
  })
})

export async function createOrganizationApiKey(
  actor: UserActorContext,
  input: CreateOrganizationApiKeyInput
) {
  return runPromiseEffectOrThrow(organizationApiKeyService.createEffect(actor, input))
}

export async function listOrganizationApiKeys(
  actor: UserActorContext,
  context: OrganizationApiKeyRequestContext
) {
  return runPromiseEffectOrThrow(organizationApiKeyService.listEffect(actor, context))
}

export async function revokeOrganizationApiKey(
  actor: UserActorContext,
  input: RevokeOrganizationApiKeyInput,
  context: OrganizationApiKeyRequestContext
) {
  return runPromiseEffectOrThrow(organizationApiKeyService.revokeEffect(actor, input, context))
}

export async function updateOrganizationApiKey(
  actor: UserActorContext,
  input: UpdateOrganizationApiKeyInput,
  context: OrganizationApiKeyRequestContext
) {
  return runPromiseEffectOrThrow(organizationApiKeyService.updateEffect(actor, input, context))
}

export const listManagedApiKeysEffect = Effect.fn("auth.server.managedApiKeys.list")(function* (
  input: ListManagedApiKeysInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const service = createManagedApiKeyService(options.authApi)

  return yield* service.listManagedApiKeysEffect(input, {
    database: options.database,
    headers: options.headers,
  })
})

export async function revokeManagedApiKey(
  input: RevokeManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  return runPromiseEffectOrThrow(revokeManagedApiKeyEffect(input, options))
}

export const revokeManagedApiKeyEffect = Effect.fn("auth.server.managedApiKeys.revoke")(function* (
  input: RevokeManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const service = createManagedApiKeyService(options.authApi)

  return yield* service.revokeManagedApiKeyEffect(input, {
    database: options.database,
  })
})

export async function updateManagedApiKey(
  input: UpdateManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  return runPromiseEffectOrThrow(updateManagedApiKeyEffect(input, options))
}

export const updateManagedApiKeyEffect = Effect.fn("auth.server.managedApiKeys.update")(function* (
  input: UpdateManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const service = createManagedApiKeyService(options.authApi)

  return yield* service.updateManagedApiKeyEffect(input, {
    database: options.database,
  })
})

export async function verifyApiKey(
  input: VerifyApiKeyInput,
  options: VerifyApiKeyEffectOptions = {}
) {
  return runPromiseEffectOrThrow(verifyApiKeyEffect(input, options))
}

export const verifyApiKeyEffect = Effect.fn("auth.server.verifyApiKey")(function* (
  input: VerifyApiKeyInput,
  options: VerifyApiKeyEffectOptions = {}
) {
  const service = createVerifyApiKeyService(options.authApi)

  return yield* service.verifyApiKeyEffect(input)
})

export type ResolveSessionActorOptions = {
  readonly authApi?: SessionAuthApi
  readonly memberships?: SessionMembershipReader
}

export async function resolveSessionActor(
  input: SessionActorResolverInput,
  options: ResolveSessionActorOptions = {}
) {
  return runPromiseEffectOrThrow(resolveSessionActorEffect(input, options))
}

export const resolveSessionActorEffect = Effect.fn("auth.server.resolveSessionActor")(function* (
  input: SessionActorResolverInput,
  options: ResolveSessionActorOptions = {}
) {
  return yield* resolveSessionActorBaseEffect(input, {
    authApi: options.authApi ?? auth.api,
    memberships: options.memberships ?? sessionMembershipReader,
  })
})

export type ResolveApplicationSessionContextOptions = {
  readonly authApi?: ApplicationContextAuthApi
  readonly memberships?: SessionMembershipReader
}

export const resolveApplicationSessionContext: ApplicationSessionContextResolver = async (
  input,
  options: ResolveApplicationSessionContextOptions = {}
) => runPromiseEffectOrThrow(resolveApplicationSessionContextEffect(input, options))

export const resolveApplicationSessionContextEffect = Effect.fn(
  "auth.server.resolveApplicationSessionContext"
)(function* (
  input: Parameters<ApplicationSessionContextResolver>[0],
  options: ResolveApplicationSessionContextOptions = {}
) {
  return yield* resolveApplicationSessionContextBaseEffect(input, {
    authApi: options.authApi ?? auth.api,
    memberships: options.memberships ?? sessionMembershipReader,
  })
})

function createManagedApiKeyService(authApi: ManagedApiKeyAuthApi | undefined): AuthServerService {
  if (!authApi) {
    return authServerService
  }

  return createAuthServerService({
    managedApiKeyAuthApi: authApi,
    verifyApiKeyAuthApi: auth.api,
  })
}

function createVerifyApiKeyService(authApi: VerifyApiKeyAuthApi | undefined): AuthServerService {
  if (!authApi) {
    return authServerService
  }

  return createAuthServerService({
    managedApiKeyAuthApi: auth.api,
    verifyApiKeyAuthApi: authApi,
  })
}

export type { Auth, AuthSession } from "./better-auth.js"
export type {
  ApplicationOrganizationContext,
  ApplicationSessionContext,
  ApplicationSessionContextResolver,
  ApplicationUserContext,
} from "./session/application-context.js"
export type {
  ProductActorContext,
  SessionActorResolver,
  SessionActorResolverInput,
  UserActorContext,
} from "./actor.js"
export type { SessionActorError, SessionActorErrorCode } from "./session/errors.js"
export type {
  BetterAuthApiKey,
  CreatedManagedApiKey,
  CreateManagedApiKeyInput,
  GetManagedApiKeyInput,
  ListManagedApiKeysInput,
  ManagedApiKey,
  ManagedApiKeyAuthApi,
  ManagedApiKeyDatabase,
  ManagedApiKeyEffectOptions,
  ManagedApiKeyList,
  RevokeManagedApiKeyInput,
  UpdateManagedApiKeyInput,
} from "./api-key/managed.js"
export type {
  CreateOrganizationApiKeyInput,
  OrganizationApiKeyService,
  OrganizationApiKeyServiceEffect,
  OrganizationApiKeyRequestContext,
  RevokeOrganizationApiKeyInput,
  UpdateOrganizationApiKeyInput,
} from "./api-key/product.js"
export type {
  VerifyApiKeyAuthApi,
  VerifyApiKeyEffectOptions,
  VerifyApiKeyInput,
} from "./api-key/verify.js"
