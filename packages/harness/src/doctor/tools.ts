import { execFileSync } from "node:child_process"

import { type HarnessContext } from "../context.js"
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

export function checkTool(spec: ToolSpec, context: HarnessContext): ToolDoctorReport {
  try {
    const version = execFileSync(spec.command, spec.args, {
      cwd: context.repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim()

    return {
      available: true,
      command: spec.displayCommand,
      error: null,
      version,
    }
  } catch (error) {
    return {
      available: false,
      command: spec.displayCommand,
      error: error instanceof Error ? error.message : String(error),
      version: null,
    }
  }
}
