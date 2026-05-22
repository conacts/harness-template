import { createApiApp, createVercelWorkspaceQueuePublisher } from "@repo/api"
import { isVercelRuntime } from "@repo/deployment/vercel"

import { createApiAgentsService } from "./agent-service.js"
import { env } from "./env.js"

const workflows = await createApiWorkflowStarter()

const app = createApiApp({
  agentsService: createApiAgentsService(),
  cronSecret: env.CRON_SECRET,
  workspaceQueuePublisher: isVercelRuntime() ? createVercelWorkspaceQueuePublisher() : undefined,
  workflows,
})

export default app

async function createApiWorkflowStarter() {
  if (process.env.VERCEL !== "1" && env.WORKFLOW_RUNTIME_ENABLED !== "1") {
    return undefined
  }

  const { createWorkflowStarter } = await import("@repo/workflows")

  return createWorkflowStarter()
}
