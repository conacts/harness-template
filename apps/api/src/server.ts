import { createApiApp, createQueueWorkspaceEvents } from "@repo/api"
import { isVercelRuntime } from "@repo/deployment/vercel"
import { createWorkflowStarter } from "@repo/workflows"

import { env } from "./env.js"

const app = createApiApp({
  cronSecret: env.CRON_SECRET,
  workspaceEvents: isVercelRuntime() ? createQueueWorkspaceEvents() : undefined,
  workflows: createWorkflowStarter(),
})

export default app
