import { createApiQueueConsumer } from "@repo/api"

import "../env.js"

export const POST = createApiQueueConsumer()
