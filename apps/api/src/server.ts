import { createApiApp, createVercelWorkspaceQueuePublisher } from "@repo/api"
import { isVercelRuntime } from "@repo/deployment/vercel"
import { createWorkflowStarter } from "@repo/workflows"

import { env } from "./env.js"

const app = createApiApp({
  cronSecret: env.CRON_SECRET,
  workspaceQueuePublisher: isVercelRuntime() ? createVercelWorkspaceQueuePublisher() : undefined,
  workflows: createWorkflowStarter(),
})

export default app
