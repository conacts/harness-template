import { readFileSync } from "node:fs"

import {
  assertVercelCronDefinitions,
  createVercelCronDefinitions,
  hasEnabledCronJobs,
  type VercelCronDefinition,
} from "@repo/cron"
import { defineConfig } from "nitro"

type VercelConfig = {
  crons?: VercelCronDefinition[]
}

type NitroOutputOptionsWithCodeSplitting = {
  inlineDynamicImports?: boolean
  manualChunks?: unknown
  codeSplitting?: boolean
}

const vercelConfig = JSON.parse(
  readFileSync(new URL("./vercel.json", import.meta.url), "utf8")
) as VercelConfig
const cronDefinitions = createVercelCronDefinitions()
const workflowsEnabled =
  hasEnabledCronJobs() &&
  (process.env.VERCEL === "1" || process.env.WORKFLOW_RUNTIME_ENABLED === "1")

assertVercelCronDefinitions(vercelConfig.crons, cronDefinitions)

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
