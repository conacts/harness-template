import { createApiApp, createVercelWorkspaceQueuePublisher } from "@repo/api"
import { isVercelRuntime } from "@repo/deployment/vercel"
import { createWorkflowStarter } from "@repo/workflows"

import { createApiAgentsService } from "./agent-service.js"
import { env } from "./env.js"

const app = createApiApp({
  agentsService: createApiAgentsService(),
  cronSecret: env.CRON_SECRET,
  workspaceQueuePublisher: isVercelRuntime() ? createVercelWorkspaceQueuePublisher() : undefined,
  workflows: createWorkflowStarter(),
})

export default app
