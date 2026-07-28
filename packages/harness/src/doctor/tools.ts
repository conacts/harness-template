import { Effect } from "effect"

import type { HarnessContext } from "../context.js"
import { HarnessProcess } from "../platform.js"
import type { ToolChecker, ToolDoctorReport, ToolName, ToolSpec } from "./types.js"

const TOOL_SPECS: Record<ToolName, ToolSpec> = {
  node: {
    args: ["--version"],
    command: "node",
    displayCommand: "node --version",
    name: "node",
  },
  pnpm: {
    args: ["--version"],
    command: "pnpm",
    displayCommand: "pnpm --version",
    name: "pnpm",
  },
  git: {
    args: ["--version"],
    command: "git",
    displayCommand: "git --version",
    name: "git",
  },
  turbo: {
    args: ["exec", "turbo", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec turbo --version",
    name: "turbo",
  },
  portless: {
    args: ["exec", "portless", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec portless --version",
    name: "portless",
  },
}

export function checkRequiredTools(
  context: HarnessContext,
  check: ToolChecker
): Record<ToolName, ToolDoctorReport> {
  return {
    git: check(TOOL_SPECS.git, context),
    node: check(TOOL_SPECS.node, context),
    pnpm: check(TOOL_SPECS.pnpm, context),
    portless: check(TOOL_SPECS.portless, context),
    turbo: check(TOOL_SPECS.turbo, context),
  }
}

export const checkRequiredToolsEffect = Effect.fn("harness.doctor.checkRequiredTools")(function* (
  context: HarnessContext
) {
  return yield* Effect.all({
    git: checkToolEffect(TOOL_SPECS.git, context),
    node: checkToolEffect(TOOL_SPECS.node, context),
    pnpm: checkToolEffect(TOOL_SPECS.pnpm, context),
    portless: checkToolEffect(TOOL_SPECS.portless, context),
    turbo: checkToolEffect(TOOL_SPECS.turbo, context),
  })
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
