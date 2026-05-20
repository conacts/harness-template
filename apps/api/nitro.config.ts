import { readFileSync } from "node:fs"

import {
  assertVercelCronDefinitions,
  createVercelCronDefinitions,
  type VercelCronDefinition,
} from "@repo/cron"
import { defineConfig } from "nitro"

type VercelConfig = {
  crons?: VercelCronDefinition[]
}

const vercelConfig = JSON.parse(
  readFileSync(new URL("./vercel.json", import.meta.url), "utf8")
) as VercelConfig
const cronDefinitions = createVercelCronDefinitions()

assertVercelCronDefinitions(vercelConfig.crons, cronDefinitions)

export default defineConfig({
  modules: ["workflow/nitro"],
  routes: {
    "/**": "./src/server.ts",
  },
  vercel: {
    config: {
      crons: cronDefinitions,
    },
  },
})
