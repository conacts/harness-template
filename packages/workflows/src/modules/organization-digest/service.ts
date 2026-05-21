import { start } from "workflow/api"
import { Effect } from "effect"

import {
  createWorkflowValidationIssues,
  WorkflowInputInvalidError,
  WorkflowResultInvalidError,
  WorkflowStartError,
} from "../../errors.js"
import {
  organizationDigestWorkflowInputSchema,
  organizationDigestWorkflowName,
  organizationDigestWorkflowRunSchema,
  type OrganizationDigestWorkflowInput,
  type OrganizationDigestWorkflowRun,
} from "./schemas.js"
import { organizationDigestWorkflow } from "./workflow.js"

export type OrganizationDigestWorkflowStarterEffect<T> = Effect.Effect<
  T,
  WorkflowInputInvalidError | WorkflowResultInvalidError | WorkflowStartError
>

export type OrganizationDigestWorkflowStarter = {
  readonly startOrganizationDigest: (
    input: OrganizationDigestWorkflowInput
  ) => Promise<OrganizationDigestWorkflowRun>
  readonly startOrganizationDigestEffect: (
    input: OrganizationDigestWorkflowInput
  ) => OrganizationDigestWorkflowStarterEffect<OrganizationDigestWorkflowRun>
}

export function createOrganizationDigestWorkflowStarter(): OrganizationDigestWorkflowStarter {
  return {
    startOrganizationDigest: (input) => Effect.runPromise(startOrganizationDigestEffect(input)),
    startOrganizationDigestEffect,
  }
}

export const startOrganizationDigestEffect = Effect.fn("workflows.organizationDigest.start")(
  function* (input: OrganizationDigestWorkflowInput) {
    const workflowInput = yield* parseOrganizationDigestInputEffect(input)
    const run = yield* Effect.tryPromise({
      try: () => start(organizationDigestWorkflow, [workflowInput]),
      catch: (cause) =>
        new WorkflowStartError({
          cause,
          message: "Failed to start organization digest workflow.",
          workflow: organizationDigestWorkflowName,
        }),
    })

    return yield* parseOrganizationDigestRunEffect(run)
  }
)

const parseOrganizationDigestInputEffect = Effect.fn("workflows.organizationDigest.parseInput")(
  function* (input: unknown) {
    return yield* Effect.try({
      try: () => organizationDigestWorkflowInputSchema.parse(input),
      catch: (cause) =>
        new WorkflowInputInvalidError({
          cause,
          issues: createWorkflowValidationIssues(cause),
          message: "Organization digest workflow input is invalid.",
          workflow: organizationDigestWorkflowName,
        }),
    })
  }
)

const parseOrganizationDigestRunEffect = Effect.fn("workflows.organizationDigest.parseRun")(
  function* (input: unknown) {
    return yield* Effect.try({
      try: () => organizationDigestWorkflowRunSchema.parse(input),
      catch: (cause) =>
        new WorkflowResultInvalidError({
          cause,
          issues: createWorkflowValidationIssues(cause),
          message: "Organization digest workflow run response is invalid.",
          workflow: organizationDigestWorkflowName,
        }),
    })
  }
)
