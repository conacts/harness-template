import { Effect } from "effect"

import { agentProfileAccessResource, requireAgentActionAccessEffect } from "../access.js"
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

    const profileId = dependencies.createProfileId()
    const profile = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          yield* requireAgentActionAccessEffect({
            actionId: "agents.profile.create",
            context,
            repository,
            resource: agentProfileAccessResource({
              organizationId: context.organizationId,
            }),
          })

          const record = yield* repository.createAgentProfileEffect({
            defaultModelProfile: input.defaultModelProfile,
            description: input.description ?? null,
            id: profileId,
            instructionsVersion: input.instructionsVersion ?? null,
            metadataJson: input.metadataJson ?? null,
            name: input.name,
            organizationId: context.organizationId,
            slug: input.slug,
          })

          yield* recordAgentProfileCreatedAuditEffect(auditService, {
            actor: context.actor,
            context: createContextAuditContext(context),
            profile: record,
          })

          return record
        })
    )

    return profile
  })

  return {
    createAgentProfileEffect,
  }
}
