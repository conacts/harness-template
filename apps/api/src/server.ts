import { serve } from "@hono/node-server"
import { app } from "@repo/api"

import { env } from "./env.js"

const port = Number(env.PORT ?? env.HARNESS_API_PORT)
const displayUrl = env.PORT ? env.HARNESS_API_URL : env.HARNESS_API_DIRECT_URL

serve(
  {
    fetch: app.fetch,
    hostname: "0.0.0.0",
    port,
  },
  (info) => {
    process.stdout.write(`API listening on ${displayUrl} (port ${info.port})\n`)
  }
)
