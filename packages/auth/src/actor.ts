import type { ApiKeyEnvironment, ApiPermissionSet } from "./api-key/config.js"

export type ProductPermissionSet = ApiPermissionSet

export type ApiKeyActorContext = {
  readonly actorType: "api_key"
  readonly apiKeyId: string
  readonly configId: string
  readonly environment: ApiKeyEnvironment
  readonly organizationId: string | null
  readonly permissions: ProductPermissionSet
}

export type SessionMembershipContext = {
  readonly id: string
  readonly role: string
}

export type UserActorContext = {
  readonly actorType: "user"
  readonly membership: SessionMembershipContext
  readonly organizationId: string
  readonly permissions: ProductPermissionSet
  readonly userId: string
}

export type ProductActorContext = ApiKeyActorContext | UserActorContext

export type SessionActorResolverInput = {
  readonly cookie: string | null
  readonly organizationId?: string
  readonly permissions?: ProductPermissionSet
}

export type SessionActorResolver = (input: SessionActorResolverInput) => Promise<UserActorContext>

export function getProductActorId(actor: ProductActorContext): string {
  return actor.actorType === "api_key" ? actor.apiKeyId : actor.userId
}

export function hasProductPermission(
  context: Pick<ProductActorContext, "permissions">,
  required: ProductPermissionSet
): boolean {
  return Object.entries(required).every(([resource, actions]) => {
    const grantedActions = context.permissions[resource] ?? []

    return actions.every((action) => grantedActions.includes(action))
  })
}
