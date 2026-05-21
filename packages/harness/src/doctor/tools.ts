import { Effect } from "effect"

import { type HarnessContext } from "../context.js"
import { HarnessProcess } from "../platform.js"
import { type ToolChecker, type ToolDoctorReport, type ToolName, type ToolSpec } from "./types.js"

const TOOL_SPECS: ToolSpec[] = [
  {
    args: ["--version"],
    command: "node",
    displayCommand: "node --version",
    name: "node",
  },
  {
    args: ["--version"],
    command: "pnpm",
    displayCommand: "pnpm --version",
    name: "pnpm",
  },
  {
    args: ["--version"],
    command: "git",
    displayCommand: "git --version",
    name: "git",
  },
  {
    args: ["exec", "turbo", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec turbo --version",
    name: "turbo",
  },
  {
    args: ["exec", "d3k", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec d3k --version",
    name: "d3k",
  },
  {
    args: ["exec", "portless", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec portless --version",
    name: "portless",
  },
]

export function checkRequiredTools(
  context: HarnessContext,
  check: ToolChecker
): Record<ToolName, ToolDoctorReport> {
  return Object.fromEntries(TOOL_SPECS.map((spec) => [spec.name, check(spec, context)])) as Record<
    ToolName,
    ToolDoctorReport
  >
}

export const checkRequiredToolsEffect = Effect.fn("harness.doctor.checkRequiredTools")(function* (
  context: HarnessContext
) {
  const entries = yield* Effect.all(
    TOOL_SPECS.map((spec) =>
      checkToolEffect(spec, context).pipe(Effect.map((report) => [spec.name, report] as const))
    )
  )

  return Object.fromEntries(entries) as Record<ToolName, ToolDoctorReport>
})

const checkToolEffect = Effect.fn("harness.doctor.checkTool")(function* (
  spec: ToolSpec,
  context: HarnessContext
) {
  const process = yield* HarnessProcess
  return yield* process
    .execFileText({
      args: spec.args,
      command: spec.command,
      cwd: context.repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
    })
    .pipe(
      Effect.match({
        onFailure: (error) => ({
          available: false,
          command: spec.displayCommand,
          error: error.message,
          version: null,
        }),
        onSuccess: (version) => ({
          available: true,
          command: spec.displayCommand,
          error: null,
          version: version.trim(),
        }),
      })
    )
})
