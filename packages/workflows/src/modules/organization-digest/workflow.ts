import { Effect } from "effect"

import {
  createWorkflowValidationIssues,
  WorkflowInputInvalidError,
  WorkflowResultInvalidError,
} from "../../errors.js"
import { runPromiseEffectOrThrow } from "../../effect.js"
import { parseWorkflowSchema } from "../../schemas.js"
import {
  organizationDigestWorkflowInputSchema,
  organizationDigestWorkflowName,
  organizationDigestWorkflowResultSchema,
  type OrganizationDigestWorkflowInput,
  type OrganizationDigestWorkflowResult,
  type OrganizationDigestWorkflowTrigger,
} from "./schemas.js"

type OrganizationDigestContext = {
  readonly organizationsScanned: number
  readonly requestedAt: string
  readonly trigger: OrganizationDigestWorkflowTrigger
}

export async function organizationDigestWorkflow(
  input: OrganizationDigestWorkflowInput
): Promise<OrganizationDigestWorkflowResult> {
  "use workflow"

  const workflowInput = await runPromiseEffectOrThrow(
    parseOrganizationDigestWorkflowInputEffect(input)
  )
  const context = await collectOrganizationDigestContext(workflowInput)
  const result = await completeOrganizationDigest(context)

  return runPromiseEffectOrThrow(parseOrganizationDigestWorkflowResultEffect(result))
}

async function collectOrganizationDigestContext(
  input: OrganizationDigestWorkflowInput
): Promise<OrganizationDigestContext> {
  "use step"

  return runPromiseEffectOrThrow(collectOrganizationDigestContextEffect(input))
}

export const collectOrganizationDigestContextEffect = Effect.fn(
  "workflows.organizationDigest.collectContext"
)((input: OrganizationDigestWorkflowInput) =>
  Effect.succeed({
    organizationsScanned: 0,
    requestedAt: input.requestedAt,
    trigger: input.trigger,
  })
)

async function completeOrganizationDigest(
  context: OrganizationDigestContext
): Promise<OrganizationDigestWorkflowResult> {
  "use step"

  return runPromiseEffectOrThrow(completeOrganizationDigestEffect(context))
}

export const completeOrganizationDigestEffect = Effect.fn("workflows.organizationDigest.complete")(
  (context: OrganizationDigestContext) =>
    Effect.succeed({
      digestId: null,
      organizationsScanned: context.organizationsScanned,
      status: "completed",
    } satisfies OrganizationDigestWorkflowResult)
)

const parseOrganizationDigestWorkflowInputEffect = Effect.fn(
  "workflows.organizationDigest.workflow.parseInput"
)(function* (input: unknown) {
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
})

const parseOrganizationDigestWorkflowResultEffect = Effect.fn(
  "workflows.organizationDigest.workflow.parseResult"
)(function* (input: unknown) {
  return yield* Effect.try({
    try: () => parseWorkflowSchema(organizationDigestWorkflowResultSchema, input),
    catch: (cause) =>
      new WorkflowResultInvalidError({
        cause,
        issues: createWorkflowValidationIssues(cause),
        message: "Organization digest workflow result is invalid.",
        workflow: organizationDigestWorkflowName,
      }),
  })
})
