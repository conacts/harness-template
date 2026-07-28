import path from "node:path"

import { createRegistrySourceGraphEffect } from "../packages/harness/src/registry-source-graph/index.js"
import { Effect, Schema } from "effect"

class RegistrySourceGraphCliError extends Schema.TaggedErrorClass<RegistrySourceGraphCliError>()(
  "RegistrySourceGraphCliError",
  {
    message: Schema.String.check(Schema.isNonEmpty()),
  }
) {}

const repoRoot = path.resolve(import.meta.dirname, "..")
const args = process.argv.slice(2).filter((arg) => arg !== "--")

const main = Effect.fn("registry.sourceGraph.report")(function* () {
  const unknownArgs = args.filter((arg) => arg !== "--check" && arg !== "--pretty")

  if (unknownArgs.length > 0) {
    return yield* Effect.fail(
      new RegistrySourceGraphCliError({
        message: `Unknown registry graph option: ${unknownArgs.join(", ")}`,
      })
    )
  }

  const graph = yield* createRegistrySourceGraphEffect({ root: repoRoot })
  const indentation = args.includes("--pretty") ? 2 : undefined
  const output = args.includes("--check")
    ? {
        findings: graph.findings,
        schemaVersion: graph.schemaVersion,
        summary: graph.summary,
      }
    : graph

  process.stdout.write(`${JSON.stringify(output, null, indentation)}\n`)

  if (args.includes("--check") && graph.findings.length > 0) {
    process.exitCode = 1
  }
})

void Effect.runPromise(main()).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
