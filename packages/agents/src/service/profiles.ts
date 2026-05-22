import { Effect } from "effect"

import { recordAgentProfileCreatedAuditEffect } from "../audit/index.js"
import { assertContextEffect, assertNonEmptyStringEffect } from "./scope.js"
import { createContextAuditContext, type AgentsServiceDependencies } from "./dependencies.js"
import type { AgentOrganizationContext } from "../agents.js"
import type { AgentsService, CreateAgentProfileInput } from "./types.js"

export function createAgentProfileOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "createAgentProfileEffect"> {
  const createAgentProfileEffect = Effect.fn("agents.service.createProfile")(function* (
    context: AgentOrganizationContext,
    input: CreateAgentProfileInput
  ) {
    yield* assertContextEffect(context)
    yield* assertNonEmptyStringEffect(input.name, "name")
    yield* assertNonEmptyStringEffect(input.slug, "slug")
    yield* assertNonEmptyStringEffect(input.defaultModelProfile, "defaultModelProfile")

    const repository = yield* dependencies.resolveRepositoryEffect()

    const profile = yield* repository.createAgentProfileEffect({
      defaultModelProfile: input.defaultModelProfile,
      description: input.description ?? null,
      id: dependencies.createProfileId(),
      instructionsVersion: input.instructionsVersion ?? null,
      metadataJson: input.metadataJson ?? null,
      name: input.name,
      organizationId: context.organizationId,
      slug: input.slug,
    })

    yield* recordAgentProfileCreatedAuditEffect(dependencies.auditService, {
      actor: context.actor,
      context: createContextAuditContext(context),
      profile,
    })

    return profile
  })

  return {
    createAgentProfileEffect,
  }
}
