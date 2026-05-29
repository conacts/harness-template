import { defineActionRegistry } from "@repo/actions"
import {
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  createActionRegistryAccessReader,
  requireAuthorizedEffect,
  type AccessActionMetadataReader,
  AccessReaderError,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { evidenceActionManifest } from "../actions.js"
import type { EvidenceRepository } from "../repository/index.js"
import type { EvidenceAccessAuthorizationInput } from "./types.js"

type EvidenceActionId =
  | "evidence.citation.attach"
  | "evidence.citations.list"
  | "evidence.claim.bundle.get"
  | "evidence.claim.create"
  | "evidence.claim.get"
  | "evidence.claim.support_status.update"
  | "evidence.claims.list"

type EvidenceAccessResourceInput = {
  readonly id?: string | null
  readonly organizationId: string
  readonly type: "evidence_citation" | "evidence_claim"
  readonly workspaceId?: string | null
}

type RequireEvidenceAccessInput = {
  readonly actionId: EvidenceActionId
  readonly authorization: EvidenceAccessAuthorizationInput
  readonly organizationId: string
  readonly repository: EvidenceRepository
  readonly resource: EvidenceAccessResourceInput
  readonly workspaceId?: string | null
}

type RequireEvidenceActionAccessInput = Omit<RequireEvidenceAccessInput, "actionId">

const requireEvidenceAccessEffect = Effect.fn("evidence.service.requireAccess")(function* (
  input: RequireEvidenceAccessInput
) {
  const registry = yield* defineActionRegistry({
    actions: evidenceActionManifest,
  }).pipe(Effect.orDie)
  const readers = createEvidenceAccessReaders({
    actionMetadata: createActionRegistryAccessReader({ registry }),
    ...input,
  })

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: input.authorization.actor,
    organizationId: input.organizationId,
    resource: {
      id: input.resource.id ?? null,
      organizationId: input.resource.organizationId,
      type: input.resource.type,
      workspaceId: input.resource.workspaceId ?? null,
    },
    workspaceId: input.workspaceId ?? input.resource.workspaceId ?? null,
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

export const requireCreateClaimAccessEffect = Effect.fn(
  "evidence.service.requireCreateClaimAccess"
)(function* (input: RequireEvidenceActionAccessInput) {
  return yield* requireEvidenceAccessEffect({
    actionId: "evidence.claim.create",
    ...input,
  })
})

export const requireListClaimsAccessEffect = Effect.fn("evidence.service.requireListClaimsAccess")(
  function* (input: RequireEvidenceActionAccessInput) {
    return yield* requireEvidenceAccessEffect({
      actionId: "evidence.claims.list",
      ...input,
    })
  }
)

export const requireGetClaimAccessEffect = Effect.fn("evidence.service.requireGetClaimAccess")(
  function* (input: RequireEvidenceActionAccessInput) {
    return yield* requireEvidenceAccessEffect({
      actionId: "evidence.claim.get",
      ...input,
    })
  }
)

export const requireGetClaimBundleAccessEffect = Effect.fn(
  "evidence.service.requireGetClaimBundleAccess"
)(function* (input: RequireEvidenceActionAccessInput) {
  return yield* requireEvidenceAccessEffect({
    actionId: "evidence.claim.bundle.get",
    ...input,
  })
})

export const requireAttachCitationAccessEffect = Effect.fn(
  "evidence.service.requireAttachCitationAccess"
)(function* (input: RequireEvidenceActionAccessInput) {
  return yield* requireEvidenceAccessEffect({
    actionId: "evidence.citation.attach",
    ...input,
  })
})

export const requireListCitationsAccessEffect = Effect.fn(
  "evidence.service.requireListCitationsAccess"
)(function* (input: RequireEvidenceActionAccessInput) {
  return yield* requireEvidenceAccessEffect({
    actionId: "evidence.citations.list",
    ...input,
  })
})

export const requireUpdateClaimSupportStatusAccessEffect = Effect.fn(
  "evidence.service.requireUpdateClaimSupportStatusAccess"
)(function* (input: RequireEvidenceActionAccessInput) {
  return yield* requireEvidenceAccessEffect({
    actionId: "evidence.claim.support_status.update",
    ...input,
  })
})

export function evidenceClaimScopeAccessResource(input: {
  readonly organizationId: string
  readonly workspaceId?: string | null
}): EvidenceAccessResourceInput {
  return {
    organizationId: input.organizationId,
    type: "evidence_claim",
    workspaceId: input.workspaceId ?? null,
  }
}

export function evidenceCitationScopeAccessResource(input: {
  readonly organizationId: string
  readonly workspaceId?: string | null
}): EvidenceAccessResourceInput {
  return {
    organizationId: input.organizationId,
    type: "evidence_citation",
    workspaceId: input.workspaceId ?? null,
  }
}

function createEvidenceAccessReaders(
  input: RequireEvidenceAccessInput & {
    readonly actionMetadata: AccessActionMetadataReader
  }
): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: input.actionMetadata,
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "evidence_access",
    resources: {
      findResourceEffect: (query) =>
        input.repository
          .getEvidenceClaimEffect({
            evidenceClaimId: query.resourceId,
            organizationId: query.organizationId,
          })
          .pipe(
            Effect.map((claim) => {
              if (!claim || query.resourceType !== "evidence_claim") {
                return null
              }

              return {
                id: claim.id,
                organizationId: claim.organizationId,
                type: "evidence_claim",
                workspaceId: claim.workspaceId ?? null,
              }
            }),
            Effect.mapError(
              (cause) =>
                new AccessReaderError({
                  cause,
                  operation: "getEvidenceClaim",
                })
            )
          ),
    },
    workspaces: {
      findWorkspaceEffect: (query) =>
        input.repository
          .evidenceWorkspaceBelongsToOrganizationEffect({
            id: query.workspaceId,
            organizationId: query.organizationId,
          })
          .pipe(
            Effect.map((belongsToOrganization) =>
              belongsToOrganization
                ? {
                    id: query.workspaceId,
                    name: null,
                    organizationId: query.organizationId,
                    slug: null,
                  }
                : null
            ),
            Effect.mapError(
              (cause) =>
                new AccessReaderError({
                  cause,
                  operation: "evidenceWorkspaceBelongsToOrganization",
                })
            )
          ),
    },
  })
}
