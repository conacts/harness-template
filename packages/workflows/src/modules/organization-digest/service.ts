import { Effect } from "effect"

import {
  createWorkflowValidationIssues,
  WorkflowInputInvalidError,
  WorkflowResultInvalidError,
  type WorkflowStartError,
} from "../../errors.js"
import {
  provideWorkflowStarterRuntime,
  WorkflowRuntime,
  type WorkflowStarterRuntimeOptions,
} from "../../runtime.js"
import { runPromiseEffectOrThrow } from "../../effect.js"
import { parseWorkflowSchema } from "../../schemas.js"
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

export type OrganizationDigestWorkflowStarterOptions = WorkflowStarterRuntimeOptions

export type OrganizationDigestWorkflowStarter = {
  readonly startOrganizationDigest: (
    input: OrganizationDigestWorkflowInput
  ) => Promise<OrganizationDigestWorkflowRun>
  readonly startOrganizationDigestEffect: (
    input: OrganizationDigestWorkflowInput
  ) => OrganizationDigestWorkflowStarterEffect<OrganizationDigestWorkflowRun>
}

export function createOrganizationDigestWorkflowStarter(
  options: OrganizationDigestWorkflowStarterOptions = {}
): OrganizationDigestWorkflowStarter {
  return {
    startOrganizationDigest: (input) =>
      runPromiseEffectOrThrow(startOrganizationDigestEffect(input, options)),
    startOrganizationDigestEffect: (input) => startOrganizationDigestEffect(input, options),
  }
}

export const startOrganizationDigestEffect = Effect.fn("workflows.organizationDigest.start")(
  function* (
    input: OrganizationDigestWorkflowInput,
    options: OrganizationDigestWorkflowStarterOptions = {}
  ) {
    return yield* provideWorkflowStarterRuntime(startOrganizationDigestProgram(input), options)
  }
)

const startOrganizationDigestProgram = Effect.fn("workflows.organizationDigest.start.program")(
  function* (input: OrganizationDigestWorkflowInput) {
    const workflowInput = yield* parseOrganizationDigestInputEffect(input)
    const workflowRuntime = yield* WorkflowRuntime
    const run = yield* workflowRuntime.start({
      args: [workflowInput],
      workflow: organizationDigestWorkflow,
      workflowName: organizationDigestWorkflowName,
    })

    return yield* parseOrganizationDigestRunEffect(run)
  }
)

const parseOrganizationDigestInputEffect = Effect.fn("workflows.organizationDigest.parseInput")(
  function* (input: unknown) {
    return yield* Effect.try({
      try: () => parseWorkflowSchema(organizationDigestWorkflowInputSchema, input),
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
      try: () => parseWorkflowSchema(organizationDigestWorkflowRunSchema, input),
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
