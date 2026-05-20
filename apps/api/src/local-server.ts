import { serve } from "@hono/node-server"
import { createApiApp } from "@repo/api"

import { env } from "./env.js"

const app = createApiApp()
const directUrl = readRequiredLocalEnv("HARNESS_API_DIRECT_URL", env.HARNESS_API_DIRECT_URL)
const port = Number(env.PORT ?? readRequiredLocalEnv("HARNESS_API_PORT", env.HARNESS_API_PORT))
const hostname = env.HOST ?? new URL(directUrl).hostname
const displayUrl = env.PORT
  ? readRequiredLocalEnv("HARNESS_API_URL", env.HARNESS_API_URL)
  : directUrl

serve(
  {
    fetch: app.fetch,
    hostname,
    port,
  },
  (info) => {
    process.stdout.write(`API listening on ${displayUrl} (port ${info.port})\n`)
  }
)

function readRequiredLocalEnv(key: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing ${key}. Run pnpm runtime:setup before API local server commands.`)
  }

  return value
}
