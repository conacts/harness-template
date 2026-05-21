import { start } from "workflow/api"
import { Context, Effect, Layer } from "effect"

import { WorkflowStartError } from "./errors.js"

export type WorkflowFunction<TArgs extends unknown[], TResult> = (
  ...args: TArgs
) => Promise<TResult>

export type StartWorkflowOptions<TArgs extends unknown[], TResult> = {
  readonly args: TArgs
  readonly workflow: WorkflowFunction<TArgs, TResult>
  readonly workflowName: string
}

export type WorkflowRunReference = {
  readonly runId: string
}

export type WorkflowStarterRuntimeOptions = {
  readonly runtime?: WorkflowRuntimeService
}

export class WorkflowRuntime extends Context.Service<
  WorkflowRuntime,
  {
    readonly start: <TArgs extends unknown[], TResult>(
      options: StartWorkflowOptions<TArgs, TResult>
    ) => Effect.Effect<WorkflowRunReference, WorkflowStartError>
  }
>()("WorkflowRuntime") {}

export type WorkflowRuntimeService = Context.Service.Shape<typeof WorkflowRuntime>

export const WorkflowRuntimeLive = Layer.succeed(WorkflowRuntime)({
  start: Effect.fn("workflows.runtime.start")(function* <TArgs extends unknown[], TResult>(
    options: StartWorkflowOptions<TArgs, TResult>
  ) {
    return yield* Effect.tryPromise({
      try: () => start(options.workflow, options.args),
      catch: (cause) =>
        new WorkflowStartError({
          cause,
          message: `Failed to start ${options.workflowName} workflow.`,
          workflow: options.workflowName,
        }),
    })
  }),
})

export function provideWorkflowRuntime<A, E, R>(effect: Effect.Effect<A, E, R>) {
  return Effect.provide(effect, WorkflowRuntimeLive)
}

export function provideWorkflowStarterRuntime<A, E, R>(
  effect: Effect.Effect<A, E, R>,
  options: WorkflowStarterRuntimeOptions = {}
) {
  return options.runtime
    ? Effect.provideService(effect, WorkflowRuntime, options.runtime)
    : provideWorkflowRuntime(effect)
}
