import { createApiQueueConsumer, createApiQueueNodeConsumer } from "@repo/api"

import "../env.js"

export const POST = createApiQueueConsumer()
export default createApiQueueNodeConsumer()
