import { readFileSync } from "node:fs"

import {
  assertVercelCronDefinitions,
  createVercelCronDefinitions,
  hasEnabledCronJobs,
  type VercelCronDefinition,
} from "@repo/cron"
import { defineConfig } from "nitro"

type NitroOutputOptionsWithCodeSplitting = {
  inlineDynamicImports?: boolean
  manualChunks?: unknown
  codeSplitting?: boolean
}

const vercelConfig = parseVercelConfig(
  JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8"))
)
const cronDefinitions = createVercelCronDefinitions()
const workflowsEnabled =
  hasEnabledCronJobs() &&
  (process.env.VERCEL === "1" || process.env.WORKFLOW_RUNTIME_ENABLED === "1")

assertVercelCronDefinitions(vercelConfig.crons, cronDefinitions)

function parseVercelConfig(value: unknown): { crons?: VercelCronDefinition[] } {
  if (!isUnknownRecord(value) || value.crons === undefined) {
    return {}
  }
  if (!Array.isArray(value.crons)) {
    throw new Error("vercel.json crons must be an array.")
  }
  const crons: VercelCronDefinition[] = []
  for (const cron of value.crons) {
    if (
      !isUnknownRecord(cron) ||
      typeof cron.path !== "string" ||
      typeof cron.schedule !== "string"
    ) {
      throw new Error("vercel.json contains an invalid cron definition.")
    }
    crons.push({ path: cron.path, schedule: cron.schedule })
  }
  return { crons }
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export default defineConfig({
  modules: workflowsEnabled ? ["workflow/nitro"] : [],
  // Stripe 22.3's conditional ESM entrypoint is not fully captured by Nitro's
  // dependency tracer. Inline Stripe without changing how database and other
  // server dependencies are externalized.
  externals: {
    inline: ["stripe"],
  },
  routes: {
    "/**": "./src/server.ts",
  },
  hooks: {
    "rollup:before"(nitro, config) {
      if (nitro.options.builder !== "rolldown" && nitro.options.builder !== "rolldown-vite") {
        return
      }

      useRolldownCodeSplittingOption(config.output)
    },
  },
  vercel: {
    config: {
      crons: cronDefinitions,
    },
  },
})

function useRolldownCodeSplittingOption(output: NitroOutputOptionsWithCodeSplitting) {
  if (output.inlineDynamicImports === undefined) {
    return
  }

  const inlineDynamicImports = output.inlineDynamicImports
  delete output.inlineDynamicImports

  if (inlineDynamicImports) {
    delete output.manualChunks
  }

  output.codeSplitting = !inlineDynamicImports
}
