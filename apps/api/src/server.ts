import { createApiApp, createQueueProjectEvents } from "@repo/api"

import "./env.js"

const app = createApiApp({
  projectEvents: createQueueProjectEvents(),
})

export default app
