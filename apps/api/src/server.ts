import { serve } from "@hono/node-server"
import { app } from "@repo/api"

import { env } from "./env.js"

serve(
  {
    fetch: app.fetch,
    hostname: "0.0.0.0",
    port: Number(env.HARNESS_API_PORT),
  },
  (info) => {
    process.stdout.write(
      `API listening on ${env.HARNESS_API_URL} (port ${info.port})\n`
    )
  }
)
