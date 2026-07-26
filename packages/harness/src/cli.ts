import { Effect } from "effect"

import {
  formatHarnessCliError,
  getHarnessCliErrorExitCode,
  runHarnessCliEffect,
} from "./internal/cli-runner.js"

async function main(): Promise<void> {
  process.exitCode = await Effect.runPromise(
    Effect.match(
      runHarnessCliEffect({
        argv: process.argv.slice(2),
        cwd: process.cwd(),
        env: process.env,
        stdout: process.stdout,
      }),
      {
        onFailure: (error) => {
          process.stderr.write(formatHarnessCliError(error))
          return getHarnessCliErrorExitCode(error)
        },
        onSuccess: (result) => result.exitCode,
      }
    )
  )
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
