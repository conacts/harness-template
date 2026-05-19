import { serve } from "@hono/node-server"

import app from "./server.js"
import { env } from "./env.js"

const port = Number(env.PORT ?? env.HARNESS_API_PORT)
const hostname = env.HARNESS_API_HOST
const displayUrl = env.PORT ? env.HARNESS_API_URL : env.HARNESS_API_DIRECT_URL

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
