import { Result } from "better-result"

import {
  formatHarnessCliError,
  getHarnessCliErrorExitCode,
  runHarnessCli,
} from "./internal/cli-runner.js"

async function main(): Promise<void> {
  const result = await runHarnessCli({
    argv: process.argv.slice(2),
    cwd: process.cwd(),
    env: process.env,
    stdout: process.stdout,
  })

  if (Result.isError(result)) {
    process.stderr.write(formatHarnessCliError(result.error))
    process.exitCode = getHarnessCliErrorExitCode(result.error)
    return
  }

  process.exitCode = result.value.exitCode
}

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
