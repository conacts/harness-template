import { Effect } from "effect"

import { agentProfileAccessResource, requireAgentActionAccessEffect } from "../access.js"
import { recordAgentProfileCreatedAuditEffect } from "../audit/index.js"
import { snapshotAgentJsonObject } from "./json.js"
import {
  assertContextEffect,
  assertNonEmptyStringEffect,
  snapshotAgentOrganizationContext,
} from "./scope.js"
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
    const preparedContext = snapshotAgentOrganizationContext(context)
    const preparedInput = {
      defaultModelProfile: input.defaultModelProfile,
      description: input.description ?? null,
      instructionsVersion: input.instructionsVersion ?? null,
      metadataJson: snapshotAgentJsonObject(input.metadataJson ?? null),
      name: input.name,
      slug: input.slug,
    } satisfies CreateAgentProfileInput

    yield* assertContextEffect(preparedContext)
    yield* assertNonEmptyStringEffect(preparedInput.name, "name")
    yield* assertNonEmptyStringEffect(preparedInput.slug, "slug")
    yield* assertNonEmptyStringEffect(preparedInput.defaultModelProfile, "defaultModelProfile")

    const profileId = dependencies.createProfileId()
    const profile = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          yield* requireAgentActionAccessEffect({
            actionId: "agents.profile.create",
            context: preparedContext,
            repository,
            resource: agentProfileAccessResource({
              organizationId: preparedContext.organizationId,
            }),
          })

          const record = yield* repository.createAgentProfileEffect({
            defaultModelProfile: preparedInput.defaultModelProfile,
            description: preparedInput.description ?? null,
            id: profileId,
            instructionsVersion: preparedInput.instructionsVersion ?? null,
            metadataJson: preparedInput.metadataJson ?? null,
            name: preparedInput.name,
            organizationId: preparedContext.organizationId,
            slug: preparedInput.slug,
          })

          yield* recordAgentProfileCreatedAuditEffect(auditService, {
            actor: preparedContext.actor,
            context: createContextAuditContext(preparedContext),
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
