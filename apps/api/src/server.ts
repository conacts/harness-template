import { createApiApp, createQueueProjectEvents } from "@repo/api"

import { env } from "./env.js"

const app = createApiApp({
  cronSecret: env.CRON_SECRET,
  projectEvents: createQueueProjectEvents(),
})

export default app
