import { Effect, type Scope } from "effect"

import {
  createOrganizationAdminWorkspaceJourneyEffect,
  type CreateOrganizationAdminWorkspaceJourneyOptions,
  type OrganizationAdminWorkspaceJourney,
} from "../scenario.js"
import type { JourneySetupError } from "../errors.js"

export type CreateOrganizationAdminWorkspaceFlow = (
  options?: CreateOrganizationAdminWorkspaceJourneyOptions
) => Effect.Effect<OrganizationAdminWorkspaceJourney, JourneySetupError, Scope.Scope>

export const createOrganizationAdminWorkspaceFlow: CreateOrganizationAdminWorkspaceFlow = Effect.fn(
  "journeys.flows.createOrganizationAdminWorkspace"
)(function* (options?: CreateOrganizationAdminWorkspaceJourneyOptions) {
  return yield* createOrganizationAdminWorkspaceJourneyEffect(options ?? {})
})
