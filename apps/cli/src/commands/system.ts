import type { OperationResponse } from "@repo/api-client"
import {
  createDoctorReportEffect,
  resolveHarnessContextEffect,
  type HarnessDoctorReport,
} from "@repo/harness"
import { Effect } from "effect"

import { failure, success, type CliResult } from "../output.js"
import {
  commandFailure,
  type ApiProbe,
  type CommandOptions,
  runApiCommandEffect,
  runApiProbeEffect,
} from "./shared.js"

export type HealthResponse = OperationResponse<"getHealth", 200>

export type ReadinessResponse = OperationResponse<"getReady", 200>

export type IdentityResponse = OperationResponse<"getIdentity", 200>

export type DoctorResponse = {
  api: {
    health: ApiProbe<HealthResponse>
    ready: ApiProbe<ReadinessResponse>
  }
  harness: HarnessDoctorReport
}

export function runHealth(options: CommandOptions = {}): Promise<CliResult<HealthResponse>> {
  return Effect.runPromise(runHealthEffect(options))
}

export function runReady(options: CommandOptions = {}): Promise<CliResult<ReadinessResponse>> {
  return Effect.runPromise(runReadyEffect(options))
}

export function runIdentity(options: CommandOptions = {}): Promise<CliResult<IdentityResponse>> {
  return Effect.runPromise(runIdentityEffect(options))
}

export function runDoctor(options: CommandOptions = {}): Promise<CliResult<DoctorResponse>> {
  return Effect.runPromise(runDoctorEffect(options))
}

const runHealthEffect = Effect.fn("cli.commands.health")(function* (options: CommandOptions = {}) {
  return yield* runApiCommandEffect<HealthResponse>("health", "/health", options)
})

const runReadyEffect = Effect.fn("cli.commands.ready")(function* (options: CommandOptions = {}) {
  return yield* runApiCommandEffect<ReadinessResponse>("ready", "/ready", options)
})

const runIdentityEffect = Effect.fn("cli.commands.identity")(function* (
  options: CommandOptions = {}
) {
  return yield* runApiCommandEffect<IdentityResponse>("identity", "/identity", options)
})

const runDoctorEffect = Effect.fn("cli.commands.doctor")(function* (options: CommandOptions = {}) {
  return yield* Effect.match(
    Effect.gen(function* () {
      const context = yield* resolveHarnessContextEffect({
        cwd: options.cwd ?? process.cwd(),
        env: options.env,
      })
      const harness = yield* createDoctorReportEffect(context)
      const health = yield* runApiProbeEffect<HealthResponse>("/health", options)
      const ready = yield* runApiProbeEffect<ReadinessResponse>("/ready", options)
      const data = {
        api: {
          health,
          ready,
        },
        harness,
      }
      const ok = harness.ok && health.ok && ready.ok

      if (!ok) {
        return failure({
          command: "doctor",
          data,
          error: {
            message: "Doctor checks failed.",
          },
        })
      }

      return success({
        command: "doctor",
        data,
      })
    }),
    {
      onFailure: (error): CliResult<DoctorResponse> => commandFailure("doctor", error),
      onSuccess: (result) => result,
    }
  )
})
