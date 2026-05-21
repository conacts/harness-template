import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  WorkflowInputInvalidError,
  WorkflowResultInvalidError,
  WorkflowStartError,
} from "../../errors.js"
import type {
  StartWorkflowOptions,
  WorkflowRunReference,
  WorkflowRuntimeService,
} from "../../runtime.js"
import { createOrganizationDigestWorkflowStarter } from "./service.js"
import { organizationDigestWorkflowName, type OrganizationDigestWorkflowInput } from "./schemas.js"
import { organizationDigestWorkflow } from "./workflow.js"

describe("createOrganizationDigestWorkflowStarter", () => {
  it("starts the organization digest workflow", async () => {
    const runtime = createTestWorkflowRuntime({
      runId: "run_123",
    })
    const starter = createOrganizationDigestWorkflowStarter({
      runtime,
    })
    const input = {
      requestedAt: "2026-05-20T00:00:00.000Z",
      trigger: "cron",
    } satisfies OrganizationDigestWorkflowInput

    await expect(starter.startOrganizationDigest(input)).resolves.toEqual({
      runId: "run_123",
    })
    expect(runtime.calls).toEqual([
      {
        args: [input],
        workflow: organizationDigestWorkflow,
        workflowName: organizationDigestWorkflowName,
      },
    ])
  })

  it.effect("starts the organization digest workflow through the Effect API", () =>
    Effect.gen(function* () {
      const runtime = createTestWorkflowRuntime({
        runId: "run_123",
      })
      const starter = createOrganizationDigestWorkflowStarter({
        runtime,
      })
      const input = {
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      } satisfies OrganizationDigestWorkflowInput

      const run = yield* starter.startOrganizationDigestEffect(input)

      assert.deepStrictEqual(run, {
        runId: "run_123",
      })
      expect(runtime.calls).toEqual([
        {
          args: [input],
          workflow: organizationDigestWorkflow,
          workflowName: organizationDigestWorkflowName,
        },
      ])
    })
  )

  it("rejects invalid workflow input before starting a run", async () => {
    const runtime = createTestWorkflowRuntime()
    const starter = createOrganizationDigestWorkflowStarter({
      runtime,
    })

    await expect(
      starter.startOrganizationDigest({
        requestedAt: "not-a-date",
        trigger: "cron",
      })
    ).rejects.toBeInstanceOf(WorkflowInputInvalidError)
    expect(runtime.calls).toEqual([])
  })

  it("rejects workflow start failures", async () => {
    const runtime = createTestWorkflowRuntime({
      failure: new WorkflowStartError({
        cause: Object.assign(new Error("workflow unavailable"), {
          code: "ETIMEDOUT",
        }),
        message: "Failed to start organization digest workflow.",
        workflow: organizationDigestWorkflowName,
      }),
    })
    const starter = createOrganizationDigestWorkflowStarter({
      runtime,
    })

    await expect(
      starter.startOrganizationDigest({
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      })
    ).rejects.toMatchObject({
      failureKind: "retryable",
    })
  })

  it("rejects invalid workflow run responses", async () => {
    const runtime = createTestWorkflowRuntime({
      runId: "",
    })
    const starter = createOrganizationDigestWorkflowStarter({
      runtime,
    })

    await expect(
      starter.startOrganizationDigest({
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      })
    ).rejects.toBeInstanceOf(WorkflowResultInvalidError)
  })
})

type WorkflowRuntimeCall = {
  readonly args: unknown[]
  readonly workflow: unknown
  readonly workflowName: string
}

type TestWorkflowRuntime = WorkflowRuntimeService & {
  readonly calls: WorkflowRuntimeCall[]
}

function createTestWorkflowRuntime(
  options: {
    readonly failure?: WorkflowStartError
    readonly runId?: string
  } = {}
): TestWorkflowRuntime {
  const calls: WorkflowRuntimeCall[] = []

  return {
    calls,
    start: <TArgs extends unknown[], TResult>(
      workflowOptions: StartWorkflowOptions<TArgs, TResult>
    ): Effect.Effect<WorkflowRunReference, WorkflowStartError> => {
      calls.push({
        args: [...workflowOptions.args],
        workflow: workflowOptions.workflow,
        workflowName: workflowOptions.workflowName,
      })

      if (options.failure) {
        return Effect.fail(options.failure)
      }

      return Effect.succeed({
        runId: options.runId ?? "run_123",
      })
    },
  }
}
