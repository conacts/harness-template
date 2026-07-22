import { Effect } from "effect"

import { createStorageService } from "./service.js"
import { parseStorageRepairCommandInput, runStorageRepairCommandEffect } from "./repair-command.js"

async function main(): Promise<void> {
  try {
    const input = parseStorageRepairCommandInput(process.argv.slice(2))
    const report = await Effect.runPromise(
      runStorageRepairCommandEffect(createStorageService(), input)
    )

    console.log(JSON.stringify(report, null, 2))
  } catch (cause) {
    console.error(JSON.stringify(createFailureReport(cause), null, 2))
    process.exitCode = 1
  }
}

function createFailureReport(cause: unknown) {
  const tagged = typeof cause === "object" && cause !== null && "_tag" in cause ? cause : null
  const message = cause instanceof Error ? cause.message : "Storage repair failed."

  return {
    command: "storage:repair",
    error: {
      message,
      tag: tagged && typeof tagged._tag === "string" ? tagged._tag : "StorageRepairCommandError",
    },
    ok: false,
  } as const
}

await main()
